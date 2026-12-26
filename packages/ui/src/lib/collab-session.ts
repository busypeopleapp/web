import type { Schema } from '@tiptap/pm/model';
import { Selection, TextSelection } from '@tiptap/pm/state';
import { Mapping, Step, type StepMap } from '@tiptap/pm/transform';
import type { EditorView } from '@tiptap/pm/view';
import {
    getVersion,
    receiveTransaction,
    sendableSteps,
} from 'prosemirror-collab';

/** A step of the document, as the server keeps it. */
export interface ICollabStep {
    /** Who made it, when known. */
    author?: null | string;
    client_id: string;
    step: Record<string, unknown>;
    version: number;
}

/** Where co-editing stands on the server. */
export interface ICollabState {
    /** The oldest step version still kept. */
    base_version: number;
    /** The document version co-editing starts from (the latest snapshot). */
    document_version: number;
    /** The step version that document version holds. */
    snapshot_steps: number;
    /** The latest step version. */
    version: number;
}

/** Why the server refused steps or a snapshot. */
export class CollabRefusal extends Error {
    constructor(
        /**
         * `stale`: steps came first, read them and send again. `reset`:
         * the document was saved outside co-editing, or steps are gone.
         */
        readonly kind: 'reset' | 'stale',
    ) {
        super(kind);
    }
}

/** How a session reaches the server; throws {@link CollabRefusal} when refused. */
export interface ICollabTransport {
    collab(): Promise<ICollabState>;
    /** The latest document version's number (0 for none). */
    latest(): Promise<number>;
    /** Sends steps; resolves with the new step version. */
    push(input: {
        client_id: string;
        document_version: number;
        steps: Record<string, unknown>[];
        version: number;
    }): Promise<number>;
    /** Saves the content outside co-editing (a step too big to send). */
    save(content: Record<string, unknown>): Promise<void>;
    /**
     * Saves a snapshot; resolves with its document version. `keepalive`:
     * the page is going away, the request must outlive it.
     */
    snapshot(
        content: Record<string, unknown>,
        stepsVersion: number,
        options?: { keepalive?: boolean },
    ): Promise<number>;
    /** The steps after a step version, 1000 at most. */
    steps(since: number): Promise<ICollabStep[]>;
}

/** Whether the user's changes are on the server. */
export type CollabStatus = 'offline' | 'saved' | 'saving';

/** Steps sent at once, at most. */
const MAX_STEPS = 200;
/** A step's JSON, at most. */
const MAX_STEP_BYTES = 32 * 1024;
/** Steps read at once, at most. */
const MAX_READ = 1000;
/** A snapshot every this many steps… */
const SNAPSHOT_STEPS = 100;
/** …or after this long of the user's changes… */
const SNAPSHOT_MS = 30_000;
/** …or once they stop for this long. */
const SNAPSHOT_QUIET_MS = 5_000;
/**
 * A snapshot sent as the page goes away, at most: a request that outlives
 * the page (`keepalive`) has 64 KiB for its body, shared with the others.
 */
const MAX_LEAVE_BYTES = 60 * 1024;
/** Keys typed within this long are sent together. */
const BATCH_MS = 50;
/** Offline: tried again after this long. */
const RETRY_MS = 3_000;
/** Maps of the latest confirmed steps kept, to place others' cursors. */
const KEPT_MAPS = 1_000;

/** A selection, in the document at a step version (to share it). */
export interface ICollabSelection {
    anchor: number;
    head: number;
    version: number;
}

interface ICollabSessionOptions {
    clientId: string;
    /** The content of that version: a snapshot equal to it isn't saved. */
    content?: null | Record<string, unknown>;
    /** The document version co-editing starts from. */
    documentVersion: number;
    /** Whether the user may change it: else no snapshots either. */
    editable: boolean;
    /**
     * Others' steps applied (references to read, who changed it last…);
     * `catchingUp` while reading those made before it was opened.
     */
    onRemote?: (steps: ICollabStep[], catchingUp: boolean) => void;
    /**
     * Co-editing must start again from the server: the steps not sent
     * yet, as JSON, to apply again on the reloaded document.
     */
    onReset: (pending: Record<string, unknown>[]) => void;
    /** A snapshot the server refused (its content): the error. */
    onSnapshotError?: (err: unknown) => void;
    onStatus: (status: CollabStatus) => void;
    /** The confirmed step version moved on (cursors to place again). */
    onVersion?: () => void;
    schema: Schema;
    /** The step version the latest snapshot holds. */
    snapshotSteps: number;
    transport: ICollabTransport;
}

/**
 * A document co-edited through the server, as prosemirror-collab's
 * central authority: the user's steps are sent (and confirmed), the
 * others' read and applied, one exchange at a time; refused steps are
 * rebased and sent again. Now and then, a snapshot of the document is
 * saved as a version.
 */
export class CollabSession {
    /** Whether some of the user's changes aren't on the server yet. */
    get pending(): boolean {
        return !!this.view && !!sendableSteps(this.view.state);
    }

    private again = false;
    private batch: null | ReturnType<typeof setTimeout> = null;
    private busy = false;
    private changedAt = 0;
    /** A version was saved: check co-editing still starts from it. */
    private checkBase = false;
    private documentVersion: number;
    /** Steps were never saved in a snapshot on opening: one is due. */
    private dueOnOpen = false;
    /** Read the steps whatever the known version (polling). */
    private forcePull = false;
    /** The highest step version the server was said to have. */
    private known = 0;
    /** The maps of the latest confirmed steps, oldest first. */
    private maps: StepMap[] = [];
    /** The step version it caught up to on opening. */
    private openedSteps = 0;
    /** Saves a snapshot once the user's changes stop. */
    private quiet: null | ReturnType<typeof setTimeout> = null;
    /** When the others' steps last came in. */
    private remoteAt = 0;
    private retry: null | ReturnType<typeof setTimeout> = null;
    /** The content last saved (a version), to save none the same. */
    private savedJSON: null | string;
    /** Caught up with the steps made before it was opened. */
    private settled = false;
    private snapshotAt = Date.now();
    private snapshotFailedAt = 0;
    private snapshotSteps: number;
    /** The step version of the snapshot on the way (0 for none). */
    private snapshotting = 0;
    /**
     * Said last. None yet: the first is always said, as a session before
     * this one may have left another.
     */
    private status: CollabStatus | null = null;
    private stopped = false;
    private view: EditorView | null = null;

    constructor(private readonly options: ICollabSessionOptions) {
        this.documentVersion = options.documentVersion;
        this.snapshotSteps = options.snapshotSteps;
        this.savedJSON = options.content
            ? JSON.stringify(options.content)
            : null;
    }

    /** The editor's view; reads what came since `known`. */
    attach(view: EditorView, known: number): void {
        this.view = view;
        this.known = known;
        this.sync();
    }

    /** The user changed the document: sent soon, with what follows. */
    changed(): void {
        this.changedAt = Date.now();
        // A snapshot once they stop (checked then: sent by then).
        if (this.quiet) clearTimeout(this.quiet);
        this.quiet = setTimeout(() => {
            this.quiet = null;
            this.sync();
        }, SNAPSHOT_QUIET_MS);
        if (this.batch) return;
        this.batch = setTimeout(() => {
            this.batch = null;
            this.sync();
        }, BATCH_MS);
    }

    /** Stops: nothing is sent nor read any more. */
    detach(): void {
        this.stopped = true;
        this.view = null;
        if (this.retry) clearTimeout(this.retry);
        if (this.batch) clearTimeout(this.batch);
        if (this.quiet) clearTimeout(this.quiet);
    }

    /**
     * Stops, the editor going: what's left to send, sent once more (when
     * no exchange is going on), whatever comes of it; nothing left, the
     * steps not in a snapshot yet saved in one.
     */
    finish(): void {
        const view = this.view;
        const busy = this.busy;
        if (view && !busy && !sendableSteps(view.state)) this.leave();
        this.detach();
        if (!view || busy) return;
        const sendable = sendableSteps(view.state);
        if (!sendable) return;
        const steps = sendable.steps
            .slice(0, MAX_STEPS)
            .map((s) => s.toJSON() as Record<string, unknown>);
        if (steps.some((s) => JSON.stringify(s).length > MAX_STEP_BYTES)) {
            return;
        }
        void this.options.transport
            .push({
                client_id: this.options.clientId,
                document_version: this.documentVersion,
                steps,
                version: sendable.version,
            })
            .catch(() => undefined);
    }

    /**
     * The page goes away (closed, hidden): the confirmed steps not in a
     * snapshot yet saved in one, in a request that outlives the page, so
     * the server never drops them as abandoned. Not when some of the
     * user's steps aren't confirmed (the document holds them: it can't be
     * saved as the server has it), nor when it's too big for such a
     * request (saved on the next opening).
     */
    leave(): void {
        const view = this.view;
        if (!view || this.stopped || !this.options.editable) return;
        if (sendableSteps(view.state)) return;
        const version = getVersion(view.state);
        if (version <= this.snapshotSteps || version <= this.snapshotting) {
            return;
        }
        const content = view.state.doc.toJSON() as Record<string, unknown>;
        const json = JSON.stringify(content);
        if (json === this.savedJSON) return;
        const body = JSON.stringify({ content, steps_version: version });
        if (new TextEncoder().encode(body).length > MAX_LEAVE_BYTES) return;
        this.snapshotAt = Date.now();
        this.snapshotting = version;
        void this.options.transport
            .snapshot(content, version, { keepalive: true })
            .then((documentVersion) => {
                if (version <= this.snapshotSteps) return;
                this.documentVersion = documentVersion;
                this.snapshotSteps = version;
                this.savedJSON = json;
            })
            // Refused or lost: the page may be gone; else tried as usual.
            .catch(() => undefined)
            .finally(() => {
                if (this.snapshotting === version) this.snapshotting = 0;
            });
    }

    /**
     * Where a position of the document at a step version is in this one:
     * moved through the steps since and the user's unsent ones, onto the
     * nearest place for a caret. Null when this document isn't there yet.
     */
    localPosition(pos: number, version: null | number): null | number {
        const view = this.view;
        if (!view) return null;
        let mapped = pos;
        // No version (an older client): as it is, onto text still.
        if (version !== null) {
            const back = getVersion(view.state) - version;
            if (back < 0 || back > this.maps.length) return null;
            for (const map of this.maps.slice(this.maps.length - back)) {
                mapped = map.map(mapped, 1);
            }
            const sendable = sendableSteps(view.state);
            for (const step of sendable?.steps ?? []) {
                mapped = step.getMap().map(mapped, 1);
            }
        }
        const doc = view.state.doc;
        const clamped = Math.max(0, Math.min(mapped, doc.content.size));
        try {
            return Selection.near(doc.resolve(clamped)).head;
        } catch {
            return null;
        }
    }

    /** Reads the steps the server has (polling, a reconnection). */
    refresh(): void {
        this.forcePull = true;
        this.sync();
    }

    /** The server has steps up to `version` (a `document.steps` frame). */
    remote(version: number): void {
        if (version <= this.known) return;
        this.known = version;
        this.sync();
    }

    /**
     * Written live by an integration, which starts co-editing again:
     * followed, but for changes on their way (their answer says so).
     */
    restarted(): void {
        if (this.view && !this.pending) this.reset([]);
    }

    /**
     * The user's selection in the document as the server has it (their
     * unsent changes taken out): others place it in theirs by its version.
     */
    sharedSelection(): ICollabSelection | null {
        const view = this.view;
        if (!view) return null;
        const { anchor, head } = view.state.selection;
        const sendable = sendableSteps(view.state);
        const back = sendable
            ? new Mapping(sendable.steps.map((step) => step.getMap())).invert()
            : null;
        return {
            anchor: back ? back.map(anchor, -1) : anchor,
            head: back ? back.map(head, -1) : head,
            version: getVersion(view.state),
        };
    }

    /** Sends and reads until nothing is left, one exchange at a time. */
    sync(): void {
        if (this.stopped) return;
        if (this.busy) {
            this.again = true;
            return;
        }
        this.busy = true;
        void (async () => {
            try {
                do {
                    this.again = false;
                    await this.round();
                } while (this.again && !this.stopped);
            } finally {
                this.busy = false;
            }
        })();
    }

    /** A version of the document was saved (by anyone). */
    versionSaved(): void {
        this.checkBase = true;
        this.sync();
    }

    /**
     * After a version was saved: a snapshot (the same steps, a newer
     * start) is followed; a save outside co-editing starts it again.
     */
    private async checkStart(): Promise<void> {
        const view = this.view;
        if (!view) return;
        const [state, latest] = await Promise.all([
            this.options.transport.collab(),
            this.options.transport.latest(),
        ]);
        const mine = getVersion(view.state);
        // A version past the snapshot: saved outside co-editing.
        const saved = latest > state.document_version;
        if (!saved && state.base_version <= mine && mine <= state.version) {
            this.documentVersion = state.document_version;
            this.snapshotSteps = state.snapshot_steps;
            this.known = Math.max(this.known, state.version);
            return;
        }
        this.reset(this.pendingJSON());
    }

    /**
     * Caught up on a page with no block at all: an empty one, as a step
     * like any, so its placeholder shows and the caret has a line.
     */
    private fillEmpty(): void {
        const view = this.view;
        if (!view || !this.options.editable) return;
        const { doc, schema } = view.state;
        if (doc.childCount > 0) return;
        const block =
            schema.topNodeType.contentMatch.defaultType?.createAndFill();
        if (!block) return;
        const tr = view.state.tr.insert(0, block);
        view.dispatch(
            tr
                .setSelection(TextSelection.create(tr.doc, 1))
                .setMeta('addToHistory', false),
        );
    }

    private keep(maps: StepMap[]): void {
        this.maps.push(...maps);
        if (this.maps.length > KEPT_MAPS) {
            this.maps.splice(0, this.maps.length - KEPT_MAPS);
        }
    }

    private pendingJSON(): Record<string, unknown>[] {
        const view = this.view;
        const sendable = view ? sendableSteps(view.state) : null;
        return (
            sendable?.steps.map((s) => s.toJSON() as Record<string, unknown>) ??
            []
        );
    }

    /** Reads and applies the steps the server has after ours. */
    private async pull(): Promise<void> {
        for (;;) {
            const view = this.view;
            if (!view) return;
            const since = getVersion(view.state);
            const steps = await this.options.transport.steps(since);
            const current = this.view;
            if (!current) return;
            const fresh = steps.filter(
                (s) => s.version > getVersion(current.state),
            );
            if (fresh.length) {
                let parsed: Step[];
                let tr: ReturnType<typeof receiveTransaction>;
                try {
                    parsed = fresh.map((s) =>
                        Step.fromJSON(this.options.schema, s.step),
                    );
                    tr = receiveTransaction(
                        current.state,
                        parsed,
                        fresh.map((s) => s.client_id),
                        { mapSelectionBackward: true },
                    );
                } catch {
                    // A step this document can't take: start again.
                    throw new CollabRefusal('reset');
                }
                // Drawing failing (a block's view) isn't the document's
                // fault: retried, not started again.
                current.dispatch(tr);
                this.keep(parsed.map((step) => step.getMap()));
                this.remoteAt = Date.now();
                this.known = Math.max(this.known, getVersion(current.state));
                this.options.onRemote?.(fresh, !this.settled);
                this.options.onVersion?.();
            }
            if (steps.length < MAX_READ) return;
        }
    }

    /** Sends the user's steps; resolves with whether there were some. */
    private async push(): Promise<boolean> {
        const view = this.view;
        if (!view) return false;
        const sendable = sendableSteps(view.state);
        if (!sendable) {
            this.setStatus('saved');
            return false;
        }
        this.setStatus('saving');
        const steps = sendable.steps.slice(0, MAX_STEPS);
        const json = steps.map((s) => s.toJSON() as Record<string, unknown>);
        if (json.some((s) => JSON.stringify(s).length > MAX_STEP_BYTES)) {
            // Too big to send as a step (a huge paste): saved as a
            // version, and co-editing starts again from it.
            await this.options.transport.save(
                view.state.doc.toJSON() as Record<string, unknown>,
            );
            this.reset([]);
            return true;
        }
        const version = await this.options.transport.push({
            client_id: this.options.clientId,
            document_version: this.documentVersion,
            steps: json,
            version: sendable.version,
        });
        const current = this.view;
        if (!current) return true;
        // Taken right after our version: the server's steps are ours.
        current.dispatch(
            receiveTransaction(
                current.state,
                steps,
                steps.map(() => this.options.clientId),
            ),
        );
        this.keep(steps.map((step) => step.getMap()));
        this.known = Math.max(this.known, version);
        this.again = true;
        this.options.onVersion?.();
        return true;
    }

    /** Refused as reset: followed, or started again. */
    private async recover(): Promise<void> {
        try {
            const view = this.view;
            if (!view) return;
            const state = await this.options.transport.collab();
            const mine = getVersion(view.state);
            if (
                state.document_version !== this.documentVersion &&
                state.base_version <= mine &&
                mine <= state.version
            ) {
                // Only a newer snapshot: send again from it.
                this.documentVersion = state.document_version;
                this.snapshotSteps = state.snapshot_steps;
                this.again = true;
                return;
            }
        } catch {
            // Can't tell: start again.
        }
        this.reset(this.pendingJSON());
    }

    private reset(pending: Record<string, unknown>[]): void {
        this.detach();
        this.options.onReset(pending);
    }

    private async round(): Promise<void> {
        const view = this.view;
        if (!view) return;
        try {
            if (this.checkBase) {
                this.checkBase = false;
                await this.checkStart();
                if (this.stopped) return;
            }
            if (this.forcePull || this.known > getVersion(view.state)) {
                this.forcePull = false;
                await this.pull();
                if (this.stopped) return;
            }
            const sent = await this.push();
            if (this.stopped) return;
            if (!this.settled) {
                this.settled = true;
                this.openedSteps = getVersion(view.state);
                // Steps no snapshot holds (left by a session gone): saved
                // in one now, before the server drops them.
                this.dueOnOpen = this.openedSteps > this.snapshotSteps;
                this.fillEmpty();
            }
            if (!sent) await this.snapshot();
            if (this.retry) {
                clearTimeout(this.retry);
                this.retry = null;
            }
        } catch (err) {
            if (err instanceof CollabRefusal) {
                if (err.kind === 'stale') {
                    // Others' steps first: read them, then send again.
                    this.forcePull = true;
                    this.again = true;
                } else {
                    await this.recover();
                }
                return;
            }
            // Offline (or the server failing): tried again later.
            this.setStatus('offline');
            if (!this.retry) {
                this.retry = setTimeout(() => {
                    this.retry = null;
                    this.forcePull = true;
                    this.sync();
                }, RETRY_MS);
            }
        }
    }

    private setStatus(status: CollabStatus): void {
        if (status === this.status) return;
        this.status = status;
        this.options.onStatus(status);
    }

    /** Saves a snapshot when due, nothing of the user's left to send. */
    private async snapshot(): Promise<void> {
        const view = this.view;
        if (!view || !this.options.editable || sendableSteps(view.state)) {
            return;
        }
        const version = getVersion(view.state);
        if (version <= this.snapshotSteps || version <= this.snapshotting) {
            return;
        }
        const now = Date.now();
        // A failed one: not again before a while.
        if (now - this.snapshotFailedAt < SNAPSHOT_MS) return;
        // On opening, steps no snapshot holds; every 100 steps made since
        // it was opened; the user's changes stopped for 5 s; 30 s after
        // the last snapshot, the user writing; or nobody having changed it
        // for 30 s (steps left by a session gone are kept too).
        const quiet = now - Math.max(this.changedAt, this.remoteAt);
        const since = Math.max(this.snapshotSteps, this.openedSteps);
        const written = this.changedAt > this.snapshotAt;
        const due =
            this.dueOnOpen ||
            version - since >= SNAPSHOT_STEPS ||
            (written && now - this.changedAt >= SNAPSHOT_QUIET_MS) ||
            (now - this.snapshotAt >= SNAPSHOT_MS &&
                (written || quiet >= SNAPSHOT_MS));
        if (!due) return;
        this.dueOnOpen = false;
        this.snapshotAt = now;
        const content = view.state.doc.toJSON() as Record<string, unknown>;
        const json = JSON.stringify(content);
        // The same content as the version last saved: no new one (the
        // steps net to nothing, or another session saved it).
        if (json === this.savedJSON) return;
        this.snapshotting = version;
        try {
            const documentVersion = await this.options.transport.snapshot(
                content,
                version,
            );
            if (version > this.snapshotSteps) {
                this.documentVersion = documentVersion;
                this.snapshotSteps = version;
                this.savedJSON = json;
            }
        } catch (err) {
            if (err instanceof CollabRefusal) {
                // Someone else's came first: theirs stands.
                if (err.kind === 'reset') this.checkBase = true;
                return;
            }
            this.snapshotFailedAt = Date.now();
            this.options.onSnapshotError?.(err);
        } finally {
            if (this.snapshotting === version) this.snapshotting = 0;
        }
    }
}
