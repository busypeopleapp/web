import * as React from 'react';

import type { IRealtimeFrame } from '@busypeople/lib/realtime/client';
import type { DocumentsApi } from '@busypeople/server/client/api';
import { Document } from '@busypeople/ui/components/document';
import APIContext from '@busypeople/ui/hooks/api/context';
import apiDefault from '@busypeople/ui/hooks/api/default';
import RealtimeContext from '@busypeople/ui/hooks/realtime/context';
import realtimeDefault from '@busypeople/ui/hooks/realtime/default';
import WorkspaceSettingsContext from '@busypeople/ui/hooks/workspace-settings/context';
import workspaceSettingsDefault from '@busypeople/ui/hooks/workspace-settings/default';
import WorkspaceContext, {
    type Workspace,
} from '@busypeople/ui/hooks/workspace/context';
import { cn } from '@busypeople/ui/lib/utils';

import type { Decorator, Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';

const paragraph = (text: string) => ({
    content: [{ content: [{ text, type: 'text' }], type: 'paragraph' }],
    type: 'doc',
});

/** A service error, as the API answers it. */
const refused = (type: string, status: number, details?: string[]) => ({
    response: { data: { details, message: type, type }, status },
});

/** An insertion of text at a position, as a step's JSON. */
const insert = (at: number, text: string) => ({
    from: at,
    slice: { content: [{ text, type: 'text' }] },
    stepType: 'replace',
    to: at,
});

/** A step inserting text, as sent. */
interface ITextStep {
    slice?: { content?: { text?: string }[] };
}

/**
 * The server of co-editing, in memory: it orders the steps (refusing
 * those not after the latest), keeps the versions, and tells the editors
 * of each new step. Two editors of the "same" document use the ids `d1`
 * and `d1-b` (one tab gives one document one client id).
 */
class FakeServer {
    /** Sends and saves answered once it resolves (see `hold`). */
    held: Promise<void> = Promise.resolve();
    listeners = new Set<(frame: IRealtimeFrame) => void>();
    /** The mark of a page an integration writes live. */
    live: null | object = null;
    /** The connection lost: reads of steps, sends and saves fail. */
    offline = false;
    /** The versions sent (snapshots and saves), with their request's options. */
    posts: {
        input: { content: object; steps_version?: number };
        options?: { fetchOptions?: { keepalive?: boolean } };
    }[] = [];
    /** How many times steps were sent. */
    pushes = 0;
    snapshot = { steps: 0, version: 1 };
    snapshotError: null | object = null;
    steps: { client_id: string; step: object; version: number }[] = [];
    /** The latest step version said to the editors. */
    told = 0;
    versions: { content: object; id: string; version: number }[] = [];

    constructor(content: object) {
        this.versions = [{ content, id: 'v1', version: 1 }];
    }

    /** Steps added by someone not on screen, and said (or not). */
    add(step: object, tell = true) {
        const version = this.steps.length + 1;
        this.steps.push({ client_id: 'someone', step, version });
        if (tell) this.tell(version);
    }

    api(): DocumentsApi {
        return {
            documentsDocumentIdCollabGet: async () => ({
                data: {
                    base_version: 0,
                    document_version: this.snapshot.version,
                    snapshot_steps: this.snapshot.steps,
                    version: this.steps.length,
                },
            }),
            documentsDocumentIdGet: async () => ({ data: { live: this.live } }),
            documentsDocumentIdStepsGet: async (
                _ws: string,
                _doc: string,
                since: number,
            ) => {
                if (this.offline) throw new Error('Network Error');
                return {
                    data: {
                        steps: this.steps.filter((s) => s.version > since),
                    },
                };
            },
            documentsDocumentIdStepsPost: async (
                _ws: string,
                _doc: string,
                input: {
                    client_id: string;
                    steps: object[];
                    version: number;
                },
            ) => {
                this.pushes += 1;
                await this.held;
                if (this.offline) throw new Error('Network Error');
                if (input.version !== this.steps.length) {
                    throw refused('StaleSteps', 409);
                }
                for (const step of input.steps) {
                    this.steps.push({
                        client_id: input.client_id,
                        step,
                        version: this.steps.length + 1,
                    });
                }
                const version = this.steps.length;
                setTimeout(() => this.tell(version));
                return { data: { version } };
            },
            documentsDocumentIdVersionsGet: async (
                _ws: string,
                _doc: string,
                range: string,
            ) => {
                const [from] = /\d+/.exec(range) ?? ['0'];
                const newest = [...this.versions].reverse();
                return { data: { list: newest.slice(+from, +from + 1) } };
            },
            documentsDocumentIdVersionsPost: async (
                _ws: string,
                _doc: string,
                input: { content: object; steps_version?: number },
                options?: { fetchOptions?: { keepalive?: boolean } },
            ) => {
                this.posts.push({ input, options });
                await this.held;
                if (this.offline) throw new Error('Network Error');
                if (this.snapshotError) throw this.snapshotError;
                const version = this.versions.length + 1;
                this.versions.push({
                    content: input.content,
                    id: `v${version}`,
                    version,
                });
                // Saved outside co-editing: it starts again from there.
                this.snapshot = {
                    steps: input.steps_version ?? this.steps.length,
                    version,
                };
                return { data: { version } };
            },
            documentsDocumentIdVersionsVersionIdGet: async (
                _ws: string,
                _doc: string,
                id: string,
            ) => ({
                data: {
                    content: this.versions.find((v) => v.id === id)?.content,
                },
            }),
        } as unknown as DocumentsApi;
    }

    /** Answers no send nor save until the function given back is called. */
    hold(): () => void {
        let release = () => undefined as void;
        this.held = new Promise((resolve) => {
            release = resolve;
        });
        return release;
    }

    /** A cursor sent by one editor, given to the other. */
    relay(type: string, data: unknown) {
        if (type !== 'document.awareness') return false;
        const frame = data as { document: string };
        const other = frame.document === 'd1' ? 'd1-b' : 'd1';
        setTimeout(() => {
            for (const listener of this.listeners) {
                listener({
                    data: { ...frame, document: other },
                    type,
                    workspace: 'w1',
                } as unknown as IRealtimeFrame);
            }
        });
        return true;
    }

    /** An integration's live save: the same version, its content replaced. */
    saveLive(content: object) {
        const latest = this.versions.at(-1)!;
        this.live = {
            expires_at: new Date(Date.now() + 60_000).toISOString(),
            started_at: '2026-12-26T10:00:00Z',
            version: latest.version,
            writer: 'bot1',
        };
        latest.content = content;
        this.say('live.saved');
    }

    /** An event of the page. */
    say(type: string) {
        for (const listener of this.listeners) {
            listener({
                data: { data: { document: 'd1' }, type },
                type: 'document.event',
                workspace: 'w1',
            } as unknown as IRealtimeFrame);
        }
    }

    tell(version: number) {
        this.told = version;
        for (const document of ['d1', 'd1-b']) {
            for (const listener of this.listeners) {
                listener({
                    data: { client_id: 'x', document, version },
                    type: 'document.steps',
                    workspace: 'w1',
                } as unknown as IRealtimeFrame);
            }
        }
    }

    /** The text the steps insert, in order. */
    typed(): string {
        return (this.steps as { step: ITextStep }[])
            .flatMap(({ step }) => step.slice?.content ?? [])
            .map((node) => node.text ?? '')
            .join('');
    }
}

let server = new FakeServer(paragraph('First version'));

/** The steps the server has, no snapshot holding them, on opening. */
interface IServerParameters {
    unsaved?: object[];
}

const withServer: Decorator = (Story, { parameters }) => {
    server = new FakeServer(paragraph('First version'));
    const { unsaved = [] } = parameters as IServerParameters;
    for (const step of unsaved) server.add(step, false);
    return (
        <APIContext.Provider
            value={{ ...apiDefault, documents: server.api(), ready: true }}
        >
            <WorkspaceContext.Provider
                value={{ ready: true, workspace: { id: 'w1' } as Workspace }}
            >
                <RealtimeContext.Provider
                    value={{
                        ...realtimeDefault,
                        send: (type, data) => server.relay(type, data),
                        subscribe: (listener) => {
                            server.listeners.add(listener);
                            return () => server.listeners.delete(listener);
                        },
                    }}
                >
                    <Story />
                </RealtimeContext.Provider>
            </WorkspaceContext.Provider>
        </APIContext.Provider>
    );
};

const meta: Meta<typeof Document> = {
    args: { canEdit: true, documentId: 'd1', profile: 'page' },
    component: Document,
    decorators: [withServer],
    title: 'UI/Document',
};

export default meta;
type Story = StoryObj<typeof Document>;

/** Two people on the same document, side by side. */
function TwoEditors() {
    return (
        <div className={cn('gap-4', 'grid', 'grid-cols-2', 'w-240')}>
            <section aria-label="Ann">
                <Document canEdit documentId="d1" profile="page" />
            </section>
            <section aria-label="Bob">
                <Document canEdit documentId="d1-b" profile="page" />
            </section>
        </div>
    );
}

/** Puts the caret at the end of an editor's first line. */
function placeCaret(section: HTMLElement) {
    const editor = section.querySelector('.tiptap') as HTMLElement;
    editor.focus();
    // The caret at the end of the first block, as a click there would.
    const range = document.createRange();
    range.selectNodeContents(editor.firstElementChild!);
    range.collapse(false);
    const selection = window.getSelection()!;
    selection.removeAllRanges();
    selection.addRange(range);
}

/** Types at the end of an editor's first line. */
async function typeIn(section: HTMLElement, text: string) {
    placeCaret(section);
    await userEvent.keyboard(text);
}

/** What one types shows at the other's, and back; both saved. */
export const TwoEditorsStayInStep: Story = {
    play: async ({ canvas }) => {
        const ann = canvas.getByRole('region', { name: 'Ann' });
        const bob = canvas.getByRole('region', { name: 'Bob' });
        await within(ann).findByText('First version');
        await within(bob).findByText('First version');

        await typeIn(ann, ' from Ann');
        await waitFor(() =>
            expect(
                within(bob).getByText('First version from Ann'),
            ).toBeVisible(),
        );
        // Ann's cursor at Bob's: in her line, not beside it.
        await waitFor(() => {
            const caret = bob.querySelector('[data-slot="remote-cursor"]');
            expect(caret?.closest('p')?.textContent).toContain(
                'First version from Ann',
            );
        });
        await typeIn(bob, ' and Bob');
        await waitFor(() =>
            expect(
                within(ann).getByText('First version from Ann and Bob'),
            ).toBeVisible(),
        );
        // Saved once the server took both editors' steps: slower on a
        // busy machine.
        await waitFor(
            () =>
                expect(
                    ann.querySelector('[data-slot="document-status"]'),
                ).toHaveAttribute('data-status', 'saved'),
            { timeout: 5000 },
        );
    },
    render: () => <TwoEditors />,
};

/** The save status shown. */
const shownStatus = (root: HTMLElement) =>
    root.querySelector('[data-slot="document-status"]');

/**
 * A slow send: "Saving…" shows (the document renders again) while it's on
 * the way, and "Saved" once answered; the steps are sent only once.
 */
export const SavedAfterASlowSend: Story = {
    play: async ({ canvas, canvasElement }) => {
        await canvas.findByText('First version');
        const release = server.hold();
        await typeIn(canvasElement, '!');
        await waitFor(() =>
            expect(shownStatus(canvasElement)).toHaveAttribute(
                'data-status',
                'saving',
            ),
        );
        release();
        await waitFor(() =>
            expect(shownStatus(canvasElement)).toHaveAttribute(
                'data-status',
                'saved',
            ),
        );
        await expect(server.pushes).toBe(1);
    },
};

/** Whether the page was last told that changes wait to be sent. */
const lastUnsent = (onUnsentChange: unknown) =>
    (onUnsentChange as ReturnType<typeof fn>).mock.calls.at(-1)?.[0] as
        boolean | undefined;

/**
 * Written offline: the page is told once that changes wait (whatever the
 * tries in between), then once they are sent.
 */
export const UnsentWhileOffline: Story = {
    args: { onUnsentChange: fn() },
    play: async ({ args, canvas, canvasElement }) => {
        await canvas.findByText('First version');
        await waitFor(() =>
            expect(shownStatus(canvasElement)).toHaveAttribute(
                'data-status',
                'saved',
            ),
        );
        // Sent at once: nothing to say.
        await typeIn(canvasElement, '!');
        await waitFor(() => {
            expect(JSON.stringify(server.steps)).toContain('!');
            expect(shownStatus(canvasElement)).toHaveAttribute(
                'data-status',
                'saved',
            );
        });
        await expect(args.onUnsentChange).not.toHaveBeenCalled();

        server.offline = true;
        await typeIn(canvasElement, '?');
        await waitFor(() => expect(lastUnsent(args.onUnsentChange)).toBe(true));
        // Tried again, in vain: still waiting, not said twice.
        const { pushes } = server;
        await typeIn(canvasElement, '?');
        await waitFor(() => expect(server.pushes).toBeGreaterThan(pushes));
        await expect(args.onUnsentChange).toHaveBeenCalledTimes(1);
        await expect(JSON.stringify(server.steps)).not.toContain('?');

        server.offline = false;
        await waitFor(
            () => expect(lastUnsent(args.onUnsentChange)).toBe(false),
            { timeout: 8_000 },
        );
        await expect(args.onUnsentChange).toHaveBeenCalledTimes(2);
        await expect(JSON.stringify(server.steps)).toContain('?');
    },
};

/** Offline with nothing written: nothing waits. */
export const NothingUnsentWhenOnlyReading: Story = {
    args: { onUnsentChange: fn() },
    play: async ({ args, canvas, canvasElement }) => {
        await canvas.findByText('First version');
        await waitFor(() =>
            expect(shownStatus(canvasElement)).toHaveAttribute(
                'data-status',
                'saved',
            ),
        );
        server.offline = true;
        // Someone else's change, which can't be read.
        server.add(insert(1, 'x'));
        await waitFor(() =>
            expect(shownStatus(canvasElement)).toHaveAttribute(
                'data-status',
                'offline',
            ),
        );
        await expect(args.onUnsentChange).not.toHaveBeenCalled();
    },
};

/** Without an answer (a connection just lost): the changes wait too. */
export const UnsentWhileSendingTakesLong: Story = {
    args: { onUnsentChange: fn() },
    play: async ({ args, canvas, canvasElement }) => {
        await canvas.findByText('First version');
        const release = server.hold();
        await typeIn(canvasElement, '!');
        await waitFor(() => expect(lastUnsent(args.onUnsentChange)).toBe(true));
        release();
        await waitFor(() =>
            expect(lastUnsent(args.onUnsentChange)).toBe(false),
        );
    },
};

/**
 * A paste too big for a step: saved as a version, co-editing starts again
 * from it, and the status says it's saved.
 */
export const SavedAfterAHugePaste: Story = {
    play: async ({ canvas, canvasElement }) => {
        await canvas.findByText('First version');
        const release = server.hold();
        placeCaret(canvasElement);
        const clipboardData = new DataTransfer();
        clipboardData.setData('text/plain', 'a'.repeat(40_000));
        canvasElement.querySelector('.tiptap')!.dispatchEvent(
            new ClipboardEvent('paste', {
                bubbles: true,
                cancelable: true,
                clipboardData,
            }),
        );
        await waitFor(() =>
            expect(shownStatus(canvasElement)).toHaveAttribute(
                'data-status',
                'saving',
            ),
        );
        release();
        await waitFor(() =>
            expect(shownStatus(canvasElement)).toHaveAttribute(
                'data-status',
                'saved',
            ),
        );
        await expect(server.versions).toHaveLength(2);
        await expect(canvas.getByText(/a{1000}/)).toBeInTheDocument();
    },
};

/**
 * Someone's step reached the server first, unsaid: the user's are
 * refused, rebased on it and sent again; both stay.
 */
export const RebasesOnStepsMissed: Story = {
    play: async ({ canvas, canvasElement }) => {
        await canvas.findByText('First version');
        // At the start, before the user's.
        server.add(insert(1, 'Their '), false);
        await typeIn(canvasElement, '!');
        await waitFor(() =>
            expect(canvas.getByText('Their First version!')).toBeVisible(),
        );
        await waitFor(() =>
            expect(server.steps.length).toBeGreaterThanOrEqual(2),
        );
    },
};

/** A reader sees the others' changes come, and no save status. */
export const ReaderFollows: Story = {
    args: { canEdit: false },
    play: async ({ canvas, canvasElement }) => {
        await canvas.findByText('First version');
        await expect(
            canvasElement.querySelector('[data-slot="document-status"]'),
        ).toBeNull();
        server.add(insert(1, 'New: '));
        await waitFor(() =>
            expect(canvas.getByText('New: First version')).toBeVisible(),
        );
    },
};

/** A snapshot the server refuses for its content: said, and why. */
export const SnapshotRefused: Story = {
    play: async ({ canvas }) => {
        server.snapshotError = refused('InvalidDocumentContent', 422, [
            'not allowed in this document: "table"',
            'doc.content[2]',
        ]);
        // Enough steps since the last snapshot for one to be due.
        await canvas.findByText('First version');
        for (let i = 0; i < 100; i += 1) server.add(insert(1, 'a'), i === 99);
        await waitFor(() =>
            expect(
                canvas.getByText('Your changes were not saved'),
            ).toBeVisible(),
        );
        await expect(
            canvas.getByText(/not allowed in this document: "table"/),
        ).toBeVisible();
    },
};

/** The save status in a page's header. */
export const StatusInAHeader: Story = {
    play: async ({ canvas }) => {
        const header = canvas.getByRole('banner');
        await waitFor(() =>
            expect(within(header).getByText('Saved')).toBeVisible(),
        );
    },
    render: function Render(args) {
        const [controls, setControls] = React.useState<HTMLElement | null>(
            null,
        );
        return (
            <div className={cn('w-160')}>
                <header>
                    <span ref={setControls} />
                </header>
                <Document {...args} controlsContainer={controls} />
            </div>
        );
    },
};

/**
 * Co-editing off in the workspace (its plan): the latest version shown,
 * saved whole a moment after a change, no steps sent.
 */
export const PlainSavesWithoutCoediting: Story = {
    decorators: [
        (Story) => (
            <WorkspaceSettingsContext.Provider
                value={{
                    ...workspaceSettingsDefault,
                    documents: {
                        ...workspaceSettingsDefault.documents,
                        coediting: false,
                    },
                    ready: true,
                }}
            >
                <Story />
            </WorkspaceSettingsContext.Provider>
        ),
    ],
    play: async ({ canvasElement }) => {
        const view = within(canvasElement);
        await view.findByText('First version');
        await typeIn(canvasElement, ' edited');
        await waitFor(
            () => {
                expect(server.versions).toHaveLength(2);
                expect(JSON.stringify(server.versions[1]?.content)).toContain(
                    'First version edited',
                );
            },
            { timeout: 5_000 },
        );
        // No step sent: only plain saves.
        await expect(server.steps).toHaveLength(0);
    },
};

/** Without co-editing: told once a save failed, not while typing. */
export const PlainUnsentWhileOffline: Story = {
    args: { onUnsentChange: fn() },
    decorators: PlainSavesWithoutCoediting.decorators,
    play: async ({ args, canvas, canvasElement }) => {
        await canvas.findByText('First version');
        server.offline = true;
        await typeIn(canvasElement, ' edited');
        await waitFor(() =>
            expect(shownStatus(canvasElement)).toHaveAttribute(
                'data-status',
                'saving',
            ),
        );
        await expect(args.onUnsentChange).not.toHaveBeenCalled();
        await waitFor(
            () => expect(lastUnsent(args.onUnsentChange)).toBe(true),
            { timeout: 5_000 },
        );
        // Sent once, then tried again later: not without a pause.
        await expect(server.posts).toHaveLength(1);
        server.offline = false;
        // Changed again: saved a moment later.
        await typeIn(canvasElement, '!');
        await waitFor(
            () => expect(lastUnsent(args.onUnsentChange)).toBe(false),
            { timeout: 5_000 },
        );
        await expect(args.onUnsentChange).toHaveBeenCalledTimes(2);
    },
};

/**
 * A read-only workspace: even an editor only reads; no save status, and
 * nothing typed nor sent.
 */
export const ReadOnlyWorkspaceSendsNothing: Story = {
    decorators: [
        (Story) => (
            <WorkspaceContext.Provider
                value={{
                    ready: true,
                    state: 'read_only',
                    workspace: { id: 'w1' } as Workspace,
                }}
            >
                <Story />
            </WorkspaceContext.Provider>
        ),
    ],
    play: async ({ canvas, canvasElement }) => {
        await canvas.findByText('First version');
        const editor = canvasElement.querySelector('.tiptap') as HTMLElement;
        await expect(editor).toHaveAttribute('contenteditable', 'false');
        await expect(
            canvasElement.querySelector('[data-slot="document-status"]'),
        ).toBeNull();
        await typeIn(canvasElement, ' edited');
        // The others' changes still come in.
        server.add(insert(1, 'New: '));
        await waitFor(() =>
            expect(canvas.getByText('New: First version')).toBeVisible(),
        );
        await expect(server.steps).toHaveLength(1);
        await expect(server.versions).toHaveLength(1);
    },
};

/** Lets some time go by, for what must not happen. */
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** The snapshots sent, and whether they outlive the page. */
const snapshots = () =>
    server.posts.filter((p) => p.input.steps_version !== undefined);

/**
 * Waits for the server to hold all of a typed text, and to have answered.
 * The status doesn't tell: it says "Saved" during a quick send, and between
 * two sends of a text typed slowly.
 */
async function confirmed(text: string) {
    await waitFor(() => {
        expect(server.typed()).toBe(text);
        // Said after the answer: the editor has it.
        expect(server.told).toBe(server.steps.length);
    });
}

/** Waits for the document loaded and its status said. */
async function loaded(root: HTMLElement) {
    await within(root).findByText(/First version/);
    await waitFor(() =>
        expect(shownStatus(root)).toHaveAttribute('data-status', 'saved'),
    );
}

/**
 * Steps no snapshot holds (left by a session gone): saved in one as soon
 * as they're applied, the user changing nothing.
 */
export const SnapshotOnOpen: Story = {
    parameters: { unsaved: [insert(1, 'Kept ')] },
    play: async ({ canvas }) => {
        await canvas.findByText('Kept First version');
        await waitFor(() => expect(snapshots()).toHaveLength(1));
        const [sent] = snapshots();
        await expect(sent.input.steps_version).toBe(1);
        await expect(JSON.stringify(sent.input.content)).toContain(
            'Kept First version',
        );
        await expect(server.snapshot.steps).toBe(1);
    },
};

/** Every step in a snapshot already: none saved on opening. */
export const NoSnapshotOnOpenWhenSaved: Story = {
    play: async ({ canvasElement }) => {
        await loaded(canvasElement);
        await wait(500);
        await expect(server.posts).toHaveLength(0);
    },
};

/** A reader may not save a snapshot: none on opening, steps unsaved or not. */
export const NoSnapshotOnOpenForAReader: Story = {
    args: { canEdit: false },
    parameters: { unsaved: [insert(1, 'Kept ')] },
    play: async ({ canvas }) => {
        await canvas.findByText('Kept First version');
        await wait(500);
        await expect(server.posts).toHaveLength(0);
    },
};

/**
 * The page going away (closed) with the user's confirmed steps in no
 * snapshot: one sent, in a request that outlives the page.
 */
export const SnapshotOnPageHide: Story = {
    play: async ({ canvasElement }) => {
        await loaded(canvasElement);
        await typeIn(canvasElement, ' edited');
        await confirmed(' edited');
        window.dispatchEvent(new PageTransitionEvent('pagehide'));
        await waitFor(() => expect(snapshots()).toHaveLength(1));
        const [sent] = snapshots();
        await expect(sent.options?.fetchOptions?.keepalive).toBe(true);
        await expect(sent.input.steps_version).toBe(server.steps.length);
        await expect(JSON.stringify(sent.input.content)).toContain(
            'First version edited',
        );
    },
};

/** The page hidden (another tab, the app minimized): the same. */
export const SnapshotWhenHidden: Story = {
    play: async ({ canvasElement }) => {
        await loaded(canvasElement);
        await typeIn(canvasElement, ' edited');
        await confirmed(' edited');
        Object.defineProperty(document, 'visibilityState', {
            configurable: true,
            get: () => 'hidden',
        });
        try {
            document.dispatchEvent(new Event('visibilitychange'));
        } finally {
            // Back to the document's own.
            delete (document as { visibilityState?: unknown }).visibilityState;
        }
        await waitFor(() => expect(snapshots()).toHaveLength(1));
        await expect(snapshots()[0].options?.fetchOptions?.keepalive).toBe(
            true,
        );
    },
};

/** Nothing newer than the last snapshot: none sent as the page goes away. */
export const NoSnapshotOnPageHideWhenSaved: Story = {
    play: async ({ canvasElement }) => {
        await loaded(canvasElement);
        window.dispatchEvent(new PageTransitionEvent('pagehide'));
        await wait(500);
        await expect(server.posts).toHaveLength(0);
    },
};

/**
 * The user's steps not confirmed yet as the page goes away: the document
 * holds them, it can't be saved as the server has it; no snapshot.
 */
export const NoSnapshotOnPageHideWhileSending: Story = {
    play: async ({ canvasElement }) => {
        await loaded(canvasElement);
        const release = server.hold();
        await typeIn(canvasElement, ' edited');
        await waitFor(() => expect(server.pushes).toBe(1));
        window.dispatchEvent(new PageTransitionEvent('pagehide'));
        await wait(200);
        release();
        await expect(server.posts).toHaveLength(0);
    },
};

/** A snapshot a few seconds after the user stops typing. */
export const SnapshotAfterTyping: Story = {
    play: async ({ canvasElement }) => {
        await loaded(canvasElement);
        await typeIn(canvasElement, ' edited');
        await waitFor(() => expect(snapshots()).toHaveLength(1), {
            timeout: 8_000,
        });
        const [sent] = snapshots();
        await expect(sent.options).toBeUndefined();
        await expect(JSON.stringify(sent.input.content)).toContain(
            'First version edited',
        );
    },
};

/** A page of paragraphs, each with its id, as the server keeps them. */
const lines = (...texts: string[]) => ({
    content: texts.map((text, i) => ({
        attrs: { 'busypeople.id': `b${i}` },
        content: [{ text, type: 'text' }],
        type: 'paragraph',
    })),
    type: 'doc',
});
const LONG = Array.from({ length: 60 }, (_, i) => `Line ${i}`);

/** What's selected in the page. */
const selected = () => window.getSelection()?.toString();

/**
 * A page opened, then written live by an integration: marked, and updated
 * in place. The reader keeps their place, their selection and the very
 * same lines; at the end, the page opens normally, at the same place.
 */
export const WrittenLive: Story = {
    args: { canEdit: false, live: null },
    decorators: [
        (Story) => (
            <div
                data-testid="scroller"
                style={{ height: 300, overflowY: 'auto', width: 480 }}
            >
                <Story />
            </div>
        ),
    ],
    play: async ({ canvas, canvasElement }) => {
        await canvas.findByText('First version');
        server.saveLive(lines(...LONG));
        await expect(
            await canvas.findByText(/is writing this page live$/),
        ).toBeInTheDocument();
        const line = await canvas.findByText('Line 30');
        await expect(
            canvas.queryByRole('button', { name: 'Edit anyway' }),
        ).toBeNull();

        const scroller = canvas.getByTestId('scroller');
        scroller.scrollTop = line.offsetTop - 100;
        const range = document.createRange();
        range.selectNodeContents(line);
        window.getSelection()!.removeAllRanges();
        window.getSelection()!.addRange(range);
        const top = line.getBoundingClientRect().top;

        // The summary at the top grows, a line is added at the end.
        server.saveLive(
            lines(
                'Line 0, a summary much longer than before. '.repeat(12),
                ...LONG.slice(1),
                'The last words',
            ),
        );
        await canvas.findByText('The last words');
        await expect(canvas.getByText('Line 30')).toBe(line);
        await expect(selected()).toBe('Line 30');
        await waitFor(() =>
            expect(
                Math.abs(line.getBoundingClientRect().top - top),
            ).toBeLessThan(3),
        );

        // Finished: a normal page again, on the final text.
        const before = scroller.scrollTop;
        server.live = null;
        server.say('live.ended');
        await waitFor(() =>
            expect(
                canvasElement.querySelector('[data-slot="document-live"]'),
            ).toBeNull(),
        );
        await expect(
            await canvas.findByText('The last words'),
        ).toBeInTheDocument();
        await waitFor(() => expect(canvas.getByText('Line 30')).not.toBe(line));
        // But for the height of the mark, gone.
        await expect(Math.abs(scroller.scrollTop - before)).toBeLessThan(150);
    },
};

/**
 * Someone who may edit reads it live too, told that editing now may lose
 * changes; they can still choose to.
 */
export const WrittenLiveForAnEditor: Story = {
    args: {
        live: {
            expires_at: '2999-01-01T00:00:00Z',
            started_at: '2026-12-26T10:00:00Z',
            version: 1,
            writer: 'bot1',
        },
    },
    play: async ({ canvas, canvasElement }) => {
        await canvas.findByText('First version');
        const text = () => canvasElement.querySelector('.tiptap');
        await expect(text()).toHaveAttribute('contenteditable', 'false');
        await expect(
            canvas.getByText(/If you edit it now, your changes may be lost\.$/),
        ).toBeVisible();
        await userEvent.click(
            canvas.getByRole('button', { name: 'Edit anyway' }),
        );
        await waitFor(() =>
            expect(text()).toHaveAttribute('contenteditable', 'true'),
        );
        await expect(
            canvas.getByText(/^You are editing it at the same time/),
        ).toBeVisible();
    },
};
