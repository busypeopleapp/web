import { attachmentFileName } from '@busypeople/lib/http/attachment';

import { describe, it } from 'vitest';

describe.concurrent('@busypeople/lib/http/attachment', () => {
    it.concurrent('reads the UTF-8 name first', ({ expect }) => {
        expect(
            attachmentFileName(
                `attachment; filename="x.zip"; filename*=UTF-8''busypeople-acme-%C3%A9t%C3%A9.zip`,
                'f.zip',
            ),
        ).toBe('busypeople-acme-été.zip');
    });

    it.concurrent('then the plain name', ({ expect }) => {
        expect(attachmentFileName('attachment; filename="a b.zip"', 'f')).toBe(
            'a b.zip',
        );
        expect(attachmentFileName('attachment; filename=c.zip', 'f')).toBe(
            'c.zip',
        );
    });

    it.concurrent('else the fallback', ({ expect }) => {
        expect(attachmentFileName(undefined, 'f.zip')).toBe('f.zip');
        expect(attachmentFileName('attachment', 'f.zip')).toBe('f.zip');
        expect(
            attachmentFileName(`attachment; filename*=UTF-8''%E0%A4%A`, 'f'),
        ).toBe('f');
    });
});
