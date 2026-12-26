import {
    type IDocsItem,
    itemActions,
} from '@busypeople/lib/documents/item-actions';

import { describe, expect, it } from 'vitest';

const page = (access: IDocsItem['access'], more?: Partial<IDocsItem>) =>
    ({
        access,
        id: 'p',
        kind: 'document',
        name: 'P',
        parent: null,
        ...more,
    }) as IDocsItem;

describe('itemActions', () => {
    it('gives a page what its access allows', () => {
        expect(itemActions(page('view'))).toEqual([
            'access',
            'copy-link',
            'export',
        ]);
        expect(itemActions(page('edit'))).toEqual([
            'rename',
            'access',
            'copy-link',
            'export',
        ]);
        expect(itemActions(page('manage'))).toEqual([
            'rename',
            'access',
            'move',
            'copy-link',
            'export',
            'trash',
        ]);
    });

    it('lets a folder be added to from the edit level', () => {
        expect(itemActions({ ...page('edit'), kind: 'folder' })).toEqual([
            'new-document',
            'new-folder',
            'import',
            'rename',
            'access',
            'copy-link',
        ]);
    });

    it('keeps system, archived and trashed items in place', () => {
        expect(
            itemActions({
                ...page('manage'),
                kind: 'folder',
                system: 'project',
            }),
        ).toEqual([
            'new-document',
            'new-folder',
            'import',
            'access',
            'copy-link',
        ]);
        // The roots hold only the folders the server keeps in them.
        for (const system of ['projects', 'integrations']) {
            expect(
                itemActions({ ...page('manage'), kind: 'folder', system }),
            ).toEqual(['access', 'copy-link']);
        }
        expect(
            itemActions({ ...page('manage'), kind: 'folder', readOnly: true }),
        ).toEqual(['access', 'copy-link']);
        expect(itemActions(page('manage', { trashed: true }))).toEqual([
            'access',
            'copy-link',
        ]);
    });

    it('leaves out imports and exports turned off', () => {
        const off = { exports: false, imports: false };
        expect(itemActions(page('view'), off)).toEqual(['access', 'copy-link']);
        expect(itemActions({ ...page('edit'), kind: 'folder' }, off)).toEqual([
            'new-document',
            'new-folder',
            'rename',
            'access',
            'copy-link',
        ]);
    });
});
