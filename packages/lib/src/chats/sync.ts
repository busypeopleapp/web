/** A change of a chat, as `GET /chats/{id}/events` and the socket send it. */
export interface IChatEvent<T = unknown> {
    data?: T;
    /**
     * Its place in the chat's history; absent, or 0 as the socket sends
     * it, for read positions (`member.read`, `thread.read`).
     */
    seq?: number;
    type: string;
}

/** A page of `GET /chats/{id}/events`. */
export interface IChatEventsPage {
    list: IChatEvent[];
    /** More events follow this page. */
    more: boolean;
}

/**
 * Thrown by `fetchEvents` when the events asked for are past the
 * workspace's retention (`410 Gone`): the timeline must be reloaded.
 */
export class ChatEventsGoneError extends Error {
    constructor() {
        super('chat events are past the retention');
        this.name = 'ChatEventsGoneError';
    }
}

interface IChatTimelineSyncOptions {
    /** Applies an event, in seq order; events without a seq at once. */
    apply: (event: IChatEvent) => void;
    /**
     * Fetches the events after a seq. Throws {@link ChatEventsGoneError}
     * when they are past the retention.
     */
    fetchEvents: (after: number) => Promise<IChatEventsPage>;
    /** Highest seq already applied (the latest loaded message's). */
    from: number;
    /** A catch-up failed for another reason; the next one retries. */
    onError?: (error: unknown) => void;
    /**
     * The events are past the retention: drop the timeline, load the
     * latest messages, then call `reset` with their highest seq.
     */
    onGone: () => void;
}

/**
 * Keeps one chat's timeline in step with the server (§4 of the chats
 * contract): applies live events in seq order, and when a seq is missing
 * or the socket reconnected, fetches the events since the last applied
 * one, page after page, before going on.
 *
 * Seqs may skip (events for other people are left out), so a gap is only
 * asked for once: after a catch-up, the events received meanwhile are
 * applied in order whatever their seqs.
 */
export class ChatTimelineSync {
    /** Highest seq applied so far. */
    get seq(): number {
        return this.lastApplied;
    }
    private buffer: IChatEvent[] = [];
    private catching: Promise<void> | null = null;
    // Bumped by reset and dispose: a catch-up started before is ignored.
    private generation = 0;
    private lastApplied: number;

    private readonly options: IChatTimelineSyncOptions;

    constructor(options: IChatTimelineSyncOptions) {
        this.options = options;
        this.lastApplied = options.from;
    }

    /**
     * Fetches every event after the last applied one, then applies the
     * live events received meanwhile. Call it after a reconnect; calls
     * during a catch-up share it.
     */
    catchUp(): Promise<void> {
        if (!this.catching) {
            const generation = this.generation;
            this.catching = this.run(generation).finally(() => {
                if (generation === this.generation) {
                    this.catching = null;
                }
            });
        }
        return this.catching;
    }

    /** Stops applying anything, including a running catch-up. */
    dispose() {
        this.generation++;
        this.buffer = [];
        this.catching = null;
    }

    /** A live event: applied now, or after the catch-up its gap needs. */
    push(event: IChatEvent) {
        // A read position: no place in the history.
        if (!event.seq) {
            this.options.apply(event);
            return;
        }
        if (event.seq <= this.lastApplied) {
            return;
        }
        // Behind a catch-up, or events left from a failed one: in line.
        if (
            this.catching ||
            this.buffer.length > 0 ||
            event.seq > this.lastApplied + 1
        ) {
            this.buffer.push(event);
            void this.catchUp();
            return;
        }
        this.applyOne(event);
    }

    /** Starts over from a seq, after the timeline was reloaded. */
    reset(from: number) {
        this.dispose();
        this.lastApplied = from;
    }

    private applyOne(event: IChatEvent) {
        this.lastApplied = event.seq ?? this.lastApplied;
        this.options.apply(event);
    }

    // Applies the buffered events above the last applied seq, in order.
    private drain() {
        const buffered = this.buffer.sort((a, b) => a.seq! - b.seq!);
        this.buffer = [];
        for (const event of buffered) {
            if (event.seq! > this.lastApplied) {
                this.applyOne(event);
            }
        }
    }

    private async run(generation: number) {
        try {
            for (;;) {
                const page = await this.options.fetchEvents(this.lastApplied);
                if (generation !== this.generation) return;
                const events = [...page.list].sort(
                    (a, b) => (a.seq ?? 0) - (b.seq ?? 0),
                );
                for (const event of events) {
                    if (event.seq === undefined || event.seq > this.lastApplied)
                        this.applyOne(event);
                }
                if (!page.more || page.list.length === 0) break;
            }
            this.drain();
        } catch (error) {
            if (generation !== this.generation) return;
            if (error instanceof ChatEventsGoneError) {
                this.buffer = [];
                this.options.onGone();
            } else {
                this.options.onError?.(error);
            }
        }
    }
}
