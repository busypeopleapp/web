import {
    DEFAULT_DOCUMENT_SETTINGS,
    parseDocumentSettings,
} from '@busypeople/lib/documents/settings';

import { describe, expect, it } from 'vitest';

const setting = (key: string, value: string) =>
    ({ key, value }) as Parameters<typeof parseDocumentSettings>[0][number];

describe('parseDocumentSettings', () => {
    it('reads the trash retention, 1 day at least', () => {
        expect(
            parseDocumentSettings([
                setting('documents.trash_retention_days', '7'),
            ]).trashRetentionDays,
        ).toBe(7);
        expect(
            parseDocumentSettings([
                setting('documents.trash_retention_days', '0'),
            ]).trashRetentionDays,
        ).toBe(30);
    });

    it('keeps the defaults when unset', () => {
        expect(parseDocumentSettings([])).toEqual(DEFAULT_DOCUMENT_SETTINGS);
    });

    it('reads the switches', () => {
        expect(
            parseDocumentSettings([
                setting('documents.coediting', 'false'),
                setting('documents.comments', ' true '),
                setting('documents.approvals', 'false'),
                setting('documents.templates', 'false'),
                setting('documents.imports', 'false'),
                setting('documents.exports', 'false'),
            ]),
        ).toEqual({
            ...DEFAULT_DOCUMENT_SETTINGS,
            approvals: false,
            coediting: false,
            comments: true,
            exports: false,
            imports: false,
            templates: false,
        });
    });

    it('reads the limits, the defaults for nonsense', () => {
        const read = parseDocumentSettings([
            setting('documents.versions_kept', '200'),
            setting('documents.export_max_mb', '10'),
        ]);
        expect(read.versionsKept).toBe(200);
        expect(read.exportMaxMB).toBe(10);
        expect(
            parseDocumentSettings([setting('documents.export_max_mb', 'x')])
                .exportMaxMB,
        ).toBe(50);
    });
});
