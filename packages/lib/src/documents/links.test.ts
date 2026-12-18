import { normalizeHref } from '@busypeople/lib/documents/links';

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
