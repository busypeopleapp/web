import {
    anyPending,
    type DataExport,
    exportStatus,
    latestOwnExport,
} from '@busypeople/lib/exports/exports';

import { describe, it } from 'vitest';

const e = (id: string, m: Partial<DataExport> = {}): DataExport => ({
    id,
    requested_at: '2026-12-01T10:00:00Z',
    status: 'ready',
    user: 'me',
    workspace: 'w1',
    workspace_name: 'Acme',
    ...m,
});

describe.concurrent('@busypeople/lib/exports/exports', () => {
    it.concurrent('reads the status, unknown as pending', ({ expect }) => {
        expect(exportStatus({ status: 'ready' })).toBe('ready');
        expect(exportStatus({ status: 'failed' })).toBe('failed');
        expect(exportStatus({ status: 'pending' })).toBe('pending');
        expect(exportStatus({ status: 'queued' })).toBe('pending');
    });

    it.concurrent('tells whether one is still being built', ({ expect }) => {
        expect(anyPending([e('a'), e('b', { status: 'failed' })])).toBe(false);
        expect(anyPending([e('a'), e('b', { status: 'pending' })])).toBe(true);
        expect(anyPending([])).toBe(false);
    });

    it.concurrent(
        'finds the user’s own latest export of a workspace',
        ({ expect }) => {
            const list = [
                e('admin', { user: 'someone' }),
                e('other', { workspace: 'w2' }),
                e('mine'),
                e('older'),
                e('gone', { workspace: null }),
            ];
            expect(latestOwnExport(list, 'w1', 'me')?.id).toBe('mine');
            expect(latestOwnExport(list, 'w3', 'me')).toBeUndefined();
        },
    );
});
