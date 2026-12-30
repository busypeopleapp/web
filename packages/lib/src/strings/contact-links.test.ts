import {
    contactParts,
    webLinkParts,
} from '@busypeople/lib/strings/contact-links';

import { describe, expect, it } from 'vitest';

const links = (text: string) =>
    contactParts(text)
        .filter((p) => p.kind !== 'text')
        .map((p) => ('href' in p ? [p.text, p.href] : []));

describe('contactParts', () => {
    it('keeps plain text as is', () => {
        expect(contactParts('Ask Marie, on floor 3.')).toEqual([
            { kind: 'text', text: 'Ask Marie, on floor 3.' },
        ]);
        expect(contactParts('')).toEqual([]);
    });

    it('links email addresses, without the sentence end', () => {
        expect(links('Write to it-help@example.co.uk.')).toEqual([
            ['it-help@example.co.uk', 'mailto:it-help@example.co.uk'],
        ]);
    });

    it('links web addresses, www ones over https', () => {
        expect(
            links('See https://help.example.com/a?b=1, or www.example.org!'),
        ).toEqual([
            [
                'https://help.example.com/a?b=1',
                'https://help.example.com/a?b=1',
            ],
            ['www.example.org', 'https://www.example.org'],
        ]);
        // A parenthesis the link opened stays in it.
        expect(links('(https://en.wikipedia.org/wiki/Foo_(bar))')).toEqual([
            [
                'https://en.wikipedia.org/wiki/Foo_(bar)',
                'https://en.wikipedia.org/wiki/Foo_(bar)',
            ],
        ]);
    });

    it('links phone numbers, dialled with their digits', () => {
        expect(links('Call +33 1 23 45 67 89 or (555) 123-4567.')).toEqual([
            ['+33 1 23 45 67 89', 'tel:+33123456789'],
            ['(555) 123-4567', 'tel:5551234567'],
        ]);
    });

    it('leaves short numbers and dates alone', () => {
        expect(links('Room 42, 9 to 5, since 2024')).toEqual([]);
    });

    it('keeps the text around the links, line breaks included', () => {
        const parts = contactParts('IT desk\nadmin@example.com\nthanks');
        expect(parts.map((p) => p.text).join('')).toBe(
            'IT desk\nadmin@example.com\nthanks',
        );
        expect(parts.map((p) => p.kind)).toEqual(['text', 'email', 'text']);
    });

    it('never reads markup', () => {
        expect(contactParts('<b>admin</b>')).toEqual([
            { kind: 'text', text: '<b>admin</b>' },
        ]);
    });
});

describe('webLinkParts', () => {
    const hrefs = (text: string) =>
        webLinkParts(text).flatMap((p) => (p.href ? [p.href] : []));

    it('links http and https addresses, without the sentence end', () => {
        expect(webLinkParts('See https://example.com/a (soon).\nBye')).toEqual([
            { href: null, text: 'See ' },
            { href: 'https://example.com/a', text: 'https://example.com/a' },
            { href: null, text: ' (soon).\nBye' },
        ]);
        expect(hrefs('http://example.com, HTTPS://example.org/x_(y)')).toEqual([
            'http://example.com',
            'HTTPS://example.org/x_(y)',
        ]);
    });

    it('links nothing else', () => {
        for (const text of [
            'www.example.com',
            'ann@example.com or +33 1 23 45 67 89',
            'javascript:alert(1) data:text/html,x ftp://example.com',
            '[text](/path) <b>bold</b>',
            'https://',
        ]) {
            expect(webLinkParts(text)).toEqual([{ href: null, text }]);
        }
        expect(webLinkParts('')).toEqual([]);
    });
});
