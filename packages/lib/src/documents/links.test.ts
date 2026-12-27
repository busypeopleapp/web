import { normalizeHref, pagePath } from '@busypeople/lib/documents/links';

import { describe, expect, it } from 'vitest';

describe('normalizeHref', () => {
    it('keeps the addresses the server takes', () => {
        expect(normalizeHref(' https://busypeople.app/docs ')).toBe(
            'https://busypeople.app/docs',
        );
        expect(normalizeHref('http://example.com')).toBe('http://example.com');
        expect(normalizeHref('mailto:ada@example.com')).toBe(
            'mailto:ada@example.com',
        );
        expect(normalizeHref('tel:+33123456789')).toBe('tel:+33123456789');
    });

    it('adds https:// to a bare address', () => {
        expect(normalizeHref('example.com/page')).toBe(
            'https://example.com/page',
        );
        expect(normalizeHref('//example.com')).toBe('https://example.com');
    });

    it('adds mailto: to an e-mail address and tel: to a phone number', () => {
        expect(normalizeHref('ada@example.com')).toBe('mailto:ada@example.com');
        expect(normalizeHref('+33 1 23 45 67 89')).toBe('tel:+33123456789');
    });

    it('refuses other schemes, empty and too long addresses', () => {
        expect(normalizeHref('javascript:alert(1)')).toBeNull();
        expect(normalizeHref('ftp://example.com')).toBeNull();
        expect(normalizeHref('   ')).toBeNull();
        expect(normalizeHref(`example.com/${'a'.repeat(2048)}`)).toBeNull();
    });
});

describe('pagePath', () => {
    const base = 'https://acme.example.com/';

    it('reads the path of a page of the workspace', () => {
        expect(pagePath('https://acme.example.com/docs/d1?v=2#b1', base)).toBe(
            '/docs/d1?v=2#b1',
        );
        expect(pagePath('https://ACME.example.com', base)).toBe('/');
    });

    it('is null for anywhere else', () => {
        for (const href of [
            'https://other.example.com/docs/d1',
            'https://acme.example.com.evil.test/docs/d1',
            'https://acme.example.com@evil.test/docs/d1',
            'http://acme.example.com/docs/d1',
            'mailto:ada@example.com',
            'javascript:alert(1)',
            '/docs/d1',
            '',
        ]) {
            expect(pagePath(href, base)).toBeNull();
        }
    });
});
