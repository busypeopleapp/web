/** A cached object URL: loading, then loaded, and who shows it. */
interface IEntry {
    promise: Promise<string>;
    /** Shown by this many: never dropped while shown. */
    refs: number;
    url?: string;
}

/**
 * Object URLs of downloaded images (avatars), by key, shared by everything
 * showing them: kept while shown, the least recently used of the others
 * dropped beyond `max`, their URLs revoked.
 */
export function createObjectUrlCache({
    load,
    max,
    revoke = (url) => URL.revokeObjectURL(url),
}: {
    /** Downloads one: an object URL. */
    load: (key: string) => Promise<string>;
    max: number;
    revoke?: (url: string) => void;
}) {
    // In insertion order: the oldest first.
    const entries = new Map<string, IEntry>();

    const prune = () => {
        for (const [key, entry] of entries) {
            if (entries.size <= max) return;
            if (entry.refs > 0) continue;
            entries.delete(key);
            if (entry.url) revoke(entry.url);
            else void entry.promise.then(revoke, () => undefined);
        }
    };

    return {
        /**
         * Takes one to show it: its URL once loaded. Give it back with
         * `release` when no longer shown.
         */
        acquire(key: string): Promise<string> {
            let entry = entries.get(key);
            if (entry) {
                // The most recently used: last.
                entries.delete(key);
            } else {
                const created: IEntry = {
                    promise: load(key).then((url) => {
                        created.url = url;
                        return url;
                    }),
                    refs: 0,
                };
                // A failed one isn't kept: tried again next time.
                created.promise.catch(() => {
                    if (entries.get(key) === created) entries.delete(key);
                });
                entry = created;
            }
            entry.refs += 1;
            entries.set(key, entry);
            prune();
            return entry.promise;
        },
        /** Its URL when already loaded (shown at once, without waiting). */
        peek(key: string): string | undefined {
            return entries.get(key)?.url;
        },
        release(key: string): void {
            const entry = entries.get(key);
            if (!entry) return;
            entry.refs = Math.max(0, entry.refs - 1);
            prune();
        },
        /** How many are kept (for tests). */
        get size() {
            return entries.size;
        },
    };
}
