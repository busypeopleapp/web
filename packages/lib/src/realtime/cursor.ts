/** An id the server gives its live changes: a lower-case UUIDv7. */
const CHANGE_ID =
    /^[\da-f]{8}-[\da-f]{4}-7[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/;

/**
 * Where a platform keeps the cursors (see {@link RealtimeCursor}) between
 * two runs of the app. `key` names the server and the user a cursor is for.
 */
export interface IRealtimeCursorStore {
    /** The cursor kept, if any. */
    load(key: string): null | Promise<null | string> | string;
    /**
     * Keeps a cursor, or forgets it (`null`). Called for every live
     * change, sometimes many in a row: it must be cheap, and not throw.
     */
    save(key: string, cursor: null | string): void;
}

/**
 * How far the live changes of a user were followed on a server: the id of
 * the last one handled, that the next socket catches up from. It outlives
 * the clients (a new token makes a new one), and may outlive the app (with
 * a store).
 */
export class RealtimeCursor {
    /**
     * A client connected with it before: what happened since may have
     * been missed.
     */
    connected = false;
    /**
     * Given up, with what it could have caught up on: what is shown must
     * be read again.
     */
    lost = false;
    /** The id to catch up from, if any. */
    get value(): null | string {
        return this.id;
    }

    private id: null | string = null;
    private loaded = false;

    constructor(
        private readonly key = '',
        private readonly store?: IRealtimeCursorStore,
    ) {}

    /** Moves on to a change just handled, never backwards. */
    advance(id: unknown) {
        // UUIDv7 in lower case: their order is the order of time.
        if (isChangeId(id) && (!this.id || id > this.id)) this.reset(id);
    }

    /** Gives the cursor up: the server can't catch up from it. */
    drop() {
        this.id = null;
        this.lost = true;
        this.store?.save(this.key, null);
    }

    /**
     * Reads the stored cursor, the first time only. Returns a promise when
     * it has to be waited for, which never fails.
     */
    load(): Promise<void> | undefined {
        if (this.loaded) return undefined;
        this.loaded = true;
        const take = (id: unknown) => {
            if (!this.id && isChangeId(id)) this.id = id;
        };
        try {
            const kept = this.store?.load(this.key);
            if (kept && typeof kept === 'object') {
                return kept.then(take, () => undefined);
            }
            take(kept);
        } catch {
            // Unreadable: as without one.
        }
        return undefined;
    }

    /** Takes the server's cursor as it is, even an older one. */
    reset(id: unknown) {
        if (!isChangeId(id) || id === this.id) return;
        this.id = id;
        this.store?.save(this.key, id);
    }
}

function isChangeId(id: unknown): id is string {
    return typeof id === 'string' && CHANGE_ID.test(id);
}
