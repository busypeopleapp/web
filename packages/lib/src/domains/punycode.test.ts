import { domainToUnicode } from '@busypeople/lib/domains/punycode';

import { describe, it } from 'vitest';

describe.concurrent('domainToUnicode()', () => {
    it.concurrent('keeps an ASCII domain', ({ expect }) => {
        expect(domainToUnicode('example.com')).toBe('example.com');
    });

    it.concurrent('decodes internationalized labels', ({ expect }) => {
        expect(domainToUnicode('xn--mnchen-3ya.de')).toBe('münchen.de');
        expect(domainToUnicode('xn--bcher-kva.example')).toBe('bücher.example');
        expect(domainToUnicode('mail.xn--fiqs8s')).toBe('mail.中国');
        expect(domainToUnicode('xn--e1afmkfd.xn--p1ai')).toBe('пример.рф');
    });

    it.concurrent('keeps a label that does not decode', ({ expect }) => {
        expect(domainToUnicode('xn--!!.com')).toBe('xn--!!.com');
    });
});
