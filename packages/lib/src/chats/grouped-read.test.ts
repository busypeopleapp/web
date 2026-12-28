import { GroupedRead } from '@busypeople/lib/chats/grouped-read';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

describe('@busypeople/lib/chats/grouped-read', () => {
    beforeEach(() => void vi.useFakeTimers());
    afterEach(() => void vi.useRealTimers());

    it('reads once for changes close together', async () => {
        const read = vi.fn(() => Promise.resolve());
        const grouped = new GroupedRead(read);
        grouped.ask();
        await vi.advanceTimersByTimeAsync(50);
        grouped.ask();
        await vi.advanceTimersByTimeAsync(5_000);
        expect(read).toHaveBeenCalledTimes(1);
    });

    it('reads again after a change that came while reading', async () => {
        let done: () => void = () => undefined;
        const read = vi.fn(
            () =>
                new Promise<void>((resolve) => {
                    done = resolve;
                }),
        );
        const grouped = new GroupedRead(read);
        grouped.ask();
        await vi.advanceTimersByTimeAsync(300);
        grouped.ask();
        grouped.ask();
        await vi.advanceTimersByTimeAsync(1_000);
        expect(read).toHaveBeenCalledTimes(1);
        done();
        await vi.advanceTimersByTimeAsync(300);
        expect(read).toHaveBeenCalledTimes(2);
    });

    it('tries a failed read again, a few times', async () => {
        const read = vi.fn(() => Promise.reject(new Error('down')));
        new GroupedRead(read).ask();
        await vi.advanceTimersByTimeAsync(600_000);
        expect(read).toHaveBeenCalledTimes(6);
    });

    it('reads nothing once stopped', async () => {
        const read = vi.fn(() => Promise.resolve());
        const grouped = new GroupedRead(read);
        grouped.ask();
        grouped.stop();
        grouped.ask();
        await vi.advanceTimersByTimeAsync(5_000);
        expect(read).not.toHaveBeenCalled();
    });
});
