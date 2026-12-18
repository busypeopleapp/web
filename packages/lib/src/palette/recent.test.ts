import {
    type IRecentItem,
    parseRecent,
    pushRecent,
} from '@busypeople/lib/palette/recent';

import { describe, expect, it } from 'vitest';

const item = (id: string, kind: IRecentItem['kind'] = 'task'): IRecentItem => ({
    href: `/x/${id}`,
    id,
    kind,
    label: id,
});

describe('pushRecent', () => {
    it('puts the item first, once, within the limit', () => {
        const list = [item('a'), item('b'), item('c')];
        expect(pushRecent(list, item('b')).map((i) => i.id)).toEqual([
            'b',
            'a',
            'c',
        ]);
        expect(pushRecent(list, item('d'), 3).map((i) => i.id)).toEqual([
            'd',
            'a',
            'b',
        ]);
    });

    it('tells kinds apart', () => {
        const list = [item('a', 'task')];
        expect(pushRecent(list, item('a', 'chat'))).toHaveLength(2);
    });
});

describe('parseRecent', () => {
    it('keeps the readable entries only', () => {
        expect(parseRecent('nope')).toEqual([]);
        expect(
            parseRecent([
                item('a'),
                { id: 'b' },
                null,
                { ...item('c'), kind: 'x' },
            ]),
        ).toEqual([item('a')]);
    });
});
