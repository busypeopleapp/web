import { linkLocale } from '@busypeople/lib/i18n/link-locale';

import { describe, expect, it } from 'vitest';

const supported = [{ code: 'en_US' }, { code: 'fr_FR' }];

describe('a mail link’s language', () => {
    it('takes a language the app has', () => {
        expect(linkLocale('fr_FR', supported)).toBe('fr_FR');
        expect(linkLocale(' en_US ', supported)).toBe('en_US');
    });

    it('ignores anything else', () => {
        expect(linkLocale(null, supported)).toBeNull();
        expect(linkLocale('', supported)).toBeNull();
        expect(linkLocale('de_DE', supported)).toBeNull();
        expect(linkLocale('fr', supported)).toBeNull();
        expect(linkLocale('<script>', supported)).toBeNull();
    });
});
