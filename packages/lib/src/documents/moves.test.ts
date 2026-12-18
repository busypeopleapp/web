import {
    dropPosition,
    type IDragItem,
    type IDropRow,
    moveFor,
} from '@busypeople/lib/documents/moves';

import { describe, expect, it } from 'vitest';

const page: IDragItem = {
    id: 'p',
    isLink: false,
    kind: 'document',
    parent: 'a',
};
const folder: IDragItem = {
    id: 'f',
    isLink: false,
    kind: 'folder',
    parent: null,
};
const folderRow: IDropRow = {
    canAddInto: true,
    id: 'b',
    kind: 'folder',
    parent: null,
    parentCanAdd: true,
};
const pageRow: IDropRow = {
    canAddInto: false,
    id: 'q',
    kind: 'document',
    parent: 'a',
    parentCanAdd: true,
};

describe('dropPosition', () => {
    it('takes items in the middle of a folder', () => {
        expect(dropPosition('folder', 5, 40)).toBe('before');
        expect(dropPosition('folder', 20, 40)).toBe('into');
        expect(dropPosition('folder', 35, 40)).toBe('after');
    });

    it('puts items before or after a page', () => {
        expect(dropPosition('document', 10, 40)).toBe('before');
        expect(dropPosition('document', 30, 40)).toBe('after');
    });
});

describe('moveFor', () => {
    it('moves a page into a folder', () => {
        expect(moveFor(page, folderRow, 'into')).toEqual({
            folder: 'b',
            id: 'p',
            kind: 'document',
        });
    });

    it('moves a folder into a folder', () => {
        expect(moveFor(folder, folderRow, 'into')).toEqual({
            id: 'f',
            kind: 'folder',
            parent: 'b',
        });
    });

    it('refuses a folder the user cannot add to', () => {
        expect(
            moveFor(page, { ...folderRow, canAddInto: false }, 'into'),
        ).toBeNull();
    });

    it('refuses a drop on itself', () => {
        expect(moveFor(folder, { ...folderRow, id: 'f' }, 'into')).toBeNull();
    });

    it('places a page next to a page', () => {
        expect(moveFor(page, pageRow, 'after')).toEqual({
            after: 'q',
            folder: 'a',
            id: 'p',
            kind: 'document',
        });
    });

    it('puts a page last when dropped next to a folder', () => {
        expect(moveFor(page, folderRow, 'before')).toEqual({
            folder: null,
            id: 'p',
            kind: 'document',
        });
    });

    it('refuses a place in a folder the user cannot add to', () => {
        expect(
            moveFor(page, { ...pageRow, parentCanAdd: false }, 'before'),
        ).toBeNull();
    });

    it('only reorders a link in its folder', () => {
        const link = { ...page, isLink: true };
        expect(moveFor(link, pageRow, 'before')).toEqual({
            before: 'q',
            folder: 'a',
            id: 'p',
            kind: 'link',
        });
        expect(moveFor(link, folderRow, 'into')).toBeNull();
        expect(moveFor(link, { ...pageRow, parent: 'c' }, 'after')).toBeNull();
    });
});
