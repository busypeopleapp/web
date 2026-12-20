/** Where someone is: `online`, `away`, `dnd` (do not disturb), `offline`. */
export type PresenceStatus = 'away' | 'dnd' | 'offline' | 'online';

/** Someone's presence, as `GET /realtime/presence` and frames give it. */
export interface IPresence {
    /**
     * Away on its own, the user being idle on every device, not by choice.
     * Absent: false.
     */
    auto?: boolean;
    last_seen?: null | string;
    status: PresenceStatus;
    user: string;
}

/** A status the user may choose (`PUT /realtime/presence`). */
export type ChosenStatus = 'away' | 'dnd' | 'online';

/**
 * The status the user chose, from their own presence: online unless they
 * chose away or do not disturb. An automatic away (idle on every device)
 * is not a choice: it lies over online, the only status it replaces.
 */
export function chosenStatus(presence: IPresence | undefined): ChosenStatus {
    if (presence?.auto) return 'online';
    const status = presence?.status;
    return status === 'away' || status === 'dnd' ? status : 'online';
}

/**
 * The presence of the people shown, for `useSyncExternalStore`: filled
 * once per person through REST (`take` tells who to fetch), then kept up
 * by `presence` frames. After a reconnect (frames may have been missed),
 * `invalidate` makes everyone fetched again.
 */
export class PresenceStore {
    private readonly entries = new Map<string, IPresence>();
    private readonly listeners = new Set<() => void>();
    private readonly requested = new Set<string>();
    private version = 0;

    /** Someone's presence; `undefined` until known. */
    get(user: string): IPresence | undefined {
        return this.entries.get(user);
    }

    /** Asks for everyone again on the next `take`. */
    invalidate() {
        this.requested.clear();
        this.notify();
    }

    /** Records presences, from REST or a frame. */
    set(list: IPresence[]) {
        for (const presence of list) {
            this.entries.set(presence.user, presence);
        }
        if (list.length) this.notify();
    }

    /** A number that changes with every change, for React. */
    snapshot = () => this.version;

    subscribe = (listener: () => void) => {
        this.listeners.add(listener);
        return () => {
            this.listeners.delete(listener);
        };
    };

    /**
     * Of these people, those not asked for yet, now marked as asked for.
     * A failed fetch gives them back with `untake`.
     */
    take(users: string[]): string[] {
        const missing = [...new Set(users)].filter(
            (u) => !this.requested.has(u),
        );
        for (const u of missing) this.requested.add(u);
        return missing;
    }

    /** Asks for these people again on the next `take`. */
    untake(users: string[]) {
        for (const u of users) this.requested.delete(u);
    }

    private notify() {
        this.version++;
        for (const listener of this.listeners) listener();
    }
}
