import guessLocale from '@busypeople/lib/i18n/guess';
import type { ILocale } from '@busypeople/locales/types/locale';

import { afterEach, describe, it, vi } from 'vitest';

function makeLocale(code: string): ILocale {
    const [language, country] = code.split('_');
    return {
        code,
        country: country || '',
        durationUnits: {},
        flag: '',
        language: language || '',
        localizedName: code,
        luxonCode: code.replace('_', '-'),
        messages: [],
        name: code,
        pluralDefinition: 'n!=1',
        pluralForms: 2,
    };
}

const enUS = makeLocale('en_US');
const enGB = makeLocale('en_GB');
const frFR = makeLocale('fr_FR');
const deDE = makeLocale('de_DE');

function mockNavigatorLanguages(languages: string[]) {
    const nav = { language: languages[0] || 'en', languages };
    vi.stubGlobal('window', { navigator: nav });
}

describe('@busypeople/lib/i18n/guess', () => {
    afterEach(() => {
        vi.unstubAllGlobals();
    });

    describe.concurrent('empty available list', () => {
        it.concurrent(
            'returns default locale when no locales available',
            ({ expect }) => {
                const result = guessLocale([]);
                expect(result.code).toBe('en_US');
            },
        );
    });

    describe.concurrent('preferred locale', () => {
        it.concurrent(
            'returns preferred locale when it matches',
            ({ expect }) => {
                const result = guessLocale([enUS, frFR, deDE], 'fr_FR');
                expect(result).toBe(frFR);
            },
        );

        it.concurrent(
            'matches preferred locale case-insensitively',
            ({ expect }) => {
                const result = guessLocale([enUS, frFR], 'FR_FR');
                expect(result).toBe(frFR);
            },
        );
    });

    describe('browser language matching', () => {
        afterEach(() => {
            vi.unstubAllGlobals();
        });

        it('ignores empty preferred string and falls back to browser', ({
            expect,
        }) => {
            mockNavigatorLanguages(['fr-FR']);
            const result = guessLocale([enUS, frFR], '');
            expect(result).toBe(frFR);
        });

        it('matches full language-country from browser', ({ expect }) => {
            mockNavigatorLanguages(['fr-FR']);
            const result = guessLocale([enUS, frFR, deDE]);
            expect(result).toBe(frFR);
        });

        it('matches language only when country does not match', ({
            expect,
        }) => {
            mockNavigatorLanguages(['en-AU']);
            const result = guessLocale([enUS, frFR]);
            expect(result).toBe(enUS);
        });

        it('matches single available locale via browser language', ({
            expect,
        }) => {
            mockNavigatorLanguages(['fr-FR']);
            const result = guessLocale([frFR]);
            expect(result).toBe(frFR);
        });

        it('tries subsequent browser languages', ({ expect }) => {
            mockNavigatorLanguages(['ja', 'de-DE']);
            const result = guessLocale([enUS, frFR, deDE]);
            expect(result).toBe(deDE);
        });

        it('prefers full match over language-only match', ({ expect }) => {
            mockNavigatorLanguages(['en-GB']);
            const result = guessLocale([enUS, enGB, frFR]);
            expect(result).toBe(enGB);
        });

        it('falls through unmatched preferred to browser match', ({
            expect,
        }) => {
            mockNavigatorLanguages(['de-DE']);
            const result = guessLocale([enUS, frFR, deDE], 'ja_JP');
            expect(result).toBe(deDE);
        });

        it('falls back to navigator.language when languages array is empty', ({
            expect,
        }) => {
            vi.stubGlobal('window', {
                navigator: { language: 'fr-FR', languages: [] },
            });
            const result = guessLocale([enUS, frFR]);
            expect(result).toBe(frFR);
        });

        it('returns default locale when no browser language matches', ({
            expect,
        }) => {
            mockNavigatorLanguages(['ja', 'ko']);
            const result = guessLocale([frFR, deDE]);
            expect(result.code).toBe('en_US');
        });
    });
});
