import {
    guessFormat,
    hasImages,
    importFormat,
    utf8Bytes,
} from '@busypeople/lib/documents/import';

import { describe, expect, it } from 'vitest';

describe('importFormat', () => {
    it('reads the extension, case aside', () => {
        expect(importFormat({ name: 'notes.md' })).toBe('markdown');
        expect(importFormat({ name: 'Notes.MARKDOWN' })).toBe('markdown');
        expect(importFormat({ name: 'page.html' })).toBe('html');
        expect(importFormat({ name: 'page.htm' })).toBe('html');
    });

    it('falls back on the type', () => {
        expect(importFormat({ name: 'notes', type: 'text/markdown' })).toBe(
            'markdown',
        );
        expect(importFormat({ name: 'page', type: 'text/html' })).toBe('html');
    });

    it('refuses anything else', () => {
        expect(importFormat({ name: 'doc.pdf', type: 'application/pdf' })).toBe(
            null,
        );
        expect(importFormat({ name: 'notes.txt' })).toBe(null);
    });
});

describe('utf8Bytes', () => {
    it('counts bytes, not characters', () => {
        expect(utf8Bytes('été')).toBe(5);
    });
});

describe('hasImages', () => {
    it('finds Markdown images, not links', () => {
        expect(hasImages('markdown', 'see ![a chart](chart.png)')).toBe(true);
        expect(hasImages('markdown', 'see [a chart](chart.png)')).toBe(false);
        expect(
            hasImages(
                'markdown',
                '![Logo](x-busypeople:file:busypeople.example:w1:f1 "Logo")',
            ),
        ).toBe(false);
    });

    it('finds HTML images', () => {
        expect(hasImages('html', '<p><IMG src="a.png"></p>')).toBe(true);
        expect(hasImages('html', '<p>image</p>')).toBe(false);
    });
});

describe('guessFormat', () => {
    it('sees HTML from its markup', () => {
        expect(guessFormat('<!DOCTYPE html><html>')).toBe('html');
        expect(guessFormat('  <h1>Plan</h1>')).toBe('html');
    });

    it('takes anything else as Markdown', () => {
        expect(guessFormat('# Plan\n\n- [ ] task')).toBe('markdown');
        expect(guessFormat('a < b')).toBe('markdown');
    });
});
