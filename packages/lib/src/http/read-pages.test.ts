import { readPages } from '@busypeople/lib/http/read-pages';

import { describe, it } from 'vitest';

/** A server with `total` items, that refuses more than 100 at once. */
const server = (total: number) => {
    const ranges: string[] = [];
    const read = (range: string) => {
        ranges.push(range);
        const [from, to] = range.slice('items='.length).split('-').map(Number);
        if (to - from + 1 > 100 || (from > 0 && from >= total)) {
            return Promise.reject(new Error(`refused: ${range}`));
        }
        const list = Array.from(
            { length: Math.min(to + 1, total) - from },
            (_, i) => from + i,
        );
        return Promise.resolve(
            from === 0 && list.length === total
                ? { data: { list }, status: 200 }
                : {
                      data: { list },
                      headers: {
                          'content-range': `items=${from}-${from + list.length - 1}/${total}`,
                      },
                      status: 206,
                  },
        );
    };
    const first = async (count: number) =>
        (await readPages(read, count, (r) => r.data.list)).flatMap(
            (r) => r.data.list,
        );
    return { first, ranges };
};

describe.concurrent('readPages()', () => {
    it.concurrent('reads up to 100 items at once', async ({ expect }) => {
        const { first, ranges } = server(500);
        expect(await first(100)).toHaveLength(100);
        expect(ranges).toEqual(['items=0-99']);
    });

    it.concurrent('goes on past 100, to what is wanted', async ({ expect }) => {
        const { first, ranges } = server(500);
        expect(await first(221)).toEqual(
            Array.from({ length: 221 }, (_, i) => i),
        );
        expect(ranges).toEqual([
            'items=0-99',
            'items=100-199',
            'items=200-220',
        ]);
    });

    it.concurrent('asks for nothing past the end', async ({ expect }) => {
        const { first, ranges } = server(200);
        expect(await first(500)).toHaveLength(200);
        expect(ranges).toEqual(['items=0-99', 'items=100-199']);
    });

    it.concurrent('reads an empty list once', async ({ expect }) => {
        const { first, ranges } = server(0);
        expect(await first(500)).toEqual([]);
        expect(ranges).toHaveLength(1);
    });
});
