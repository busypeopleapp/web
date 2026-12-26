import {
    documentEventTargets,
    levelKey,
} from '@busypeople/lib/documents/events';

import { describe, expect, it } from 'vitest';

describe('documentEventTargets', () => {
    it('reads a move: the item and both levels', () => {
        expect(
            documentEventTargets({
                data: { folder: 'f', folders: ['a'], root: true },
                type: 'folder.moved',
            }),
        ).toEqual({
            items: ['f'],
            labels: false,
            levels: ['a', null],
            shared: true,
            wide: false,
        });
    });

    it('reads nothing again at each save of a page written live', () => {
        const targets = (type: string) =>
            documentEventTargets({ data: { document: 'd' }, type }).items;
        expect(targets('live.saved')).toEqual([]);
        expect(targets('live.ended')).toEqual(['d']);
    });

    it('reads tag and property changes', () => {
        expect(
            documentEventTargets({ data: {}, type: 'labels.changed' }),
        ).toEqual({
            items: [],
            labels: true,
            levels: [],
            shared: false,
            wide: false,
        });
        expect(
            documentEventTargets({
                data: { document: 'd' },
                type: 'properties.changed',
            }).items,
        ).toEqual(['d']);
    });

    it('reads access and trash changes as wide', () => {
        expect(
            documentEventTargets({
                data: { folder: 'f' },
                type: 'access.changed',
            }).wide,
        ).toBe(true);
        expect(
            documentEventTargets({
                data: { folder: 'f' },
                type: 'folder.trashed',
            }).wide,
        ).toBe(true);
        expect(
            documentEventTargets({
                data: { document: 'd' },
                type: 'document.renamed',
            }).wide,
        ).toBe(false);
    });

    it('reads nothing from a malformed frame', () => {
        expect(documentEventTargets(null)).toEqual({
            items: [],
            labels: false,
            levels: [],
            shared: false,
            wide: false,
        });
    });
});

describe('documentEventTargets, shared', () => {
    it('refreshes what is shared on access, owners and links changes', () => {
        for (const type of [
            'access.changed',
            'owners.changed',
            'links.changed',
        ]) {
            expect(documentEventTargets({ data: {}, type }).shared).toBe(true);
        }
        expect(
            documentEventTargets({ data: {}, type: 'document.renamed' }).shared,
        ).toBe(false);
    });
});

describe('levelKey', () => {
    it('names the root', () => {
        expect(levelKey(null)).toBe('root');
        expect(levelKey('f')).toBe('f');
    });
});
