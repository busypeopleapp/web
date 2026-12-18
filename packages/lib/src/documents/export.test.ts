import { exportFileName } from '@busypeople/lib/documents/export';

import { describe, expect, it } from 'vitest';

describe('exportFileName', () => {
    it('takes the UTF-8 name first', () => {
        expect(
            exportFileName(
                `attachment; filename="Ete.pdf"; filename*=UTF-8''%C3%89t%C3%A9.pdf`,
                'x',
                'pdf',
            ),
        ).toBe('Été.pdf');
    });

    it('takes the plain name, quoted or not', () => {
        expect(
            exportFileName('attachment; filename="Plan.md"', 'x', 'markdown'),
        ).toBe('Plan.md');
        expect(
            exportFileName('attachment; filename=Plan.html', 'x', 'html'),
        ).toBe('Plan.html');
    });

    it('falls back on the page name and the extension', () => {
        expect(exportFileName(null, 'Plan: Q1/Q2', 'docx')).toBe(
            'Plan  Q1 Q2.docx',
        );
        expect(exportFileName(undefined, '  ', 'pdf')).toBe('page.pdf');
    });
});
