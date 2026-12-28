/** What comes within this long is read once. */
const GROUP_MS = 200;
/** After a read that failed: 1 s, then longer, this many times. */
const RETRY_MS = 1_000;
const MAX_RETRIES = 5;

/**
 * Reads something again when told it changed, grouped: several changes
 * close together are one read, never two at once, and always one after
 * the last change. A failed read is tried again a few times.
 */
export class GroupedRead {
    private again = false;
    private failures = 0;
    private readonly read: () => Promise<unknown>;
    private reading = false;
    private stopped = false;
    private timer: ReturnType<typeof setTimeout> | undefined;

    constructor(read: () => Promise<unknown>) {
        this.read = read;
    }

    /** It changed: read soon. */
    ask() {
        this.failures = 0;
        if (this.reading) this.again = true;
        else this.plan(GROUP_MS);
    }

    /** Nothing is read any more. */
    stop() {
        this.stopped = true;
        clearTimeout(this.timer);
    }

    private plan(wait: number) {
        if (this.stopped) return;
        clearTimeout(this.timer);
        this.timer = setTimeout(() => void this.run(), wait);
    }

    private async run() {
        this.reading = true;
        this.again = false;
        let failed = false;
        try {
            await this.read();
        } catch {
            failed = true;
        }
        this.reading = false;
        if (this.again) this.plan(GROUP_MS);
        else if (failed && this.failures < MAX_RETRIES) {
            this.plan(RETRY_MS * 2 ** this.failures++);
        }
    }
}
