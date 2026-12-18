/** A paginated answer's `Content-Range`: the items it holds, of how many. */
export interface IContentRange {
    /** The last item's index, inclusive; null for an empty range (`*`). */
    end: null | number;
    /** The first item's index; null for an empty range (`*`). */
    start: null | number;
    /** How many items match in all; null when unknown (`*`). */
    total: null | number;
}

// `items 0-49/100`, `items=0-49/100`, `items */0`, `items 0-49/*`.
const CONTENT_RANGE = /^\s*items[\s=]+(?:(\d+)-(\d+)|\*)\s*\/\s*(\d+|\*)\s*$/i;

/**
 * The `Content-Range` of a paginated answer, from its headers (axios'
 * `AxiosHeaders` or a plain object); null when absent or unreadable.
 *
 * @param headers - The answer's headers.
 */
export function contentRange(headers: unknown): IContentRange | null {
    const read = (headers as { get?: (name: string) => unknown } | undefined)
        ?.get;
    const raw =
        typeof read === 'function'
            ? read.call(headers, 'content-range')
            : (headers as Record<string, unknown> | undefined)?.[
                  'content-range'
              ];
    const match = typeof raw === 'string' ? CONTENT_RANGE.exec(raw) : null;
    if (!match) return null;
    const [, start, end, total] = match;
    return {
        end: end === undefined ? null : Number(end),
        start: start === undefined ? null : Number(start),
        total: total === '*' ? null : Number(total),
    };
}

/**
 * Whether a page of a paginated answer is the last one, so no next page is
 * asked for: the server refuses a range starting at or past the total
 * (`416`).
 *
 * - `200`: everything came in one answer.
 * - A `Content-Range` with a total: last once its inclusive end reaches it
 *   (`items 50-99/100` is the last of 100), or when the range is empty.
 * - Otherwise (no total known): last when the page holds fewer items than
 *   asked for, or none.
 *
 * @param res      - The answer: its status and headers.
 * @param received - How many items the page holds.
 * @param pageSize - How many items were asked for.
 */
export function isLastPage(
    res: { headers?: unknown; status: number },
    received: number,
    pageSize: number,
): boolean {
    if (res.status === 200 || received === 0) return true;
    const range = contentRange(res.headers);
    if (range?.total !== null && range?.total !== undefined) {
        return range.end === null || range.end + 1 >= range.total;
    }
    return received < pageSize;
}
