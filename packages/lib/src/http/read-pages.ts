import { isLastPage } from '@busypeople/lib/http/content-range';

/** The most items the server gives at once: it refuses a longer range. */
const MAX_RANGE = 100;

/**
 * Reads the first `count` items of a paginated list, in as many requests as
 * the server's limit needs, one after the other. Stops at the last page.
 *
 * @param fetcher - Reads a range (`items=0-99`).
 * @param count   - How many items are wanted, at least one.
 * @param itemsOf - The items of an answer that the range counts.
 * @returns The answers, in order: one at least.
 */
export async function readPages<
    R extends { headers?: unknown; status: number },
>(
    fetcher: (range: string) => Promise<R>,
    count: number,
    itemsOf: (res: R) => unknown[],
): Promise<R[]> {
    const pages: R[] = [];
    let read = 0;
    for (;;) {
        const size = Math.min(MAX_RANGE, count - read);
        const res = await fetcher(`items=${read}-${read + size - 1}`);
        pages.push(res);
        const received = itemsOf(res).length;
        read += received;
        if (read >= count || isLastPage(res, received, size)) return pages;
    }
}
