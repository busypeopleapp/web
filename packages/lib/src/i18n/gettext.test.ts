import Gettext from '@busypeople/lib/i18n/gettext';
import type { ILocale } from '@busypeople/locales/types/locale';

import { describe, it } from 'vitest';

const enUS: ILocale = {
    code: 'en_US',
    country: 'US',
    durationUnits: {},
    flag: '🇺🇸',
    language: 'en',
    localizedName: 'English (United States)',
    luxonCode: 'en-US',
    messages: [
        {
            message: 'Hello',
            translations: ['Hi'],
        },
        {
            message: 'Hello %s',
            translations: ['Hi %s'],
        },
        {
            context: 'greeting',
            message: 'Hello',
            translations: ['Hey'],
        },
        {
            domain: 'app',
            message: 'Hello',
            translations: ['Howdy'],
        },
        {
            context: 'greeting',
            domain: 'app',
            message: 'Hello',
            translations: ['Yo'],
        },
        {
            message: '%d item',
            messagePlural: '%d items',
            translations: ['%d item', '%d items'],
        },
        {
            context: 'cart',
            message: '%d item',
            messagePlural: '%d items',
            translations: ['%d cart item', '%d cart items'],
        },
        {
            domain: 'shop',
            message: '%d item',
            messagePlural: '%d items',
            translations: ['%d shop item', '%d shop items'],
        },
        {
            context: 'cart',
            domain: 'shop',
            message: '%d item',
            messagePlural: '%d items',
            translations: ['%d shop cart item', '%d shop cart items'],
        },
    ],
    name: 'English (United States)',
    pluralDefinition: 'n!=1',
    pluralForms: 2,
};

const frFR: ILocale = {
    code: 'fr_FR',
    country: 'FR',
    durationUnits: {},
    flag: '🇫🇷',
    language: 'fr',
    localizedName: 'Français (France)',
    luxonCode: 'fr',
    messages: [
        {
            message: 'Hello',
            translations: ['Bonjour'],
        },
        {
            message: '%d item',
            messagePlural: '%d items',
            translations: ['%d article', '%d articles'],
        },
    ],
    name: 'French (France)',
    pluralDefinition: 'n>1',
    pluralForms: 2,
};

describe.concurrent('@busypeople/lib/i18n/gettext', () => {
    describe.concurrent('_()', () => {
        it.concurrent('returns translated message', ({ expect }) => {
            const gt = new Gettext(enUS);
            expect(gt._('Hello')).toBe('Hi');
        });

        it.concurrent(
            'returns original when no translation found',
            ({ expect }) => {
                const gt = new Gettext(enUS);
                expect(gt._('Unknown')).toBe('Unknown');
            },
        );

        it.concurrent('applies sprintf formatting', ({ expect }) => {
            const gt = new Gettext(enUS);
            expect(gt._('Hello %s', 'World')).toBe('Hi World');
        });

        it.concurrent(
            'applies sprintf formatting with several variables',
            ({ expect }) => {
                const gt = new Gettext(enUS);
                expect(gt._('Unknown %s: %s', 'a', 'b')).toBe('Unknown a: b');
            },
        );
    });

    describe.concurrent('Get()', () => {
        it.concurrent('returns translated message', ({ expect }) => {
            const gt = new Gettext(enUS);
            expect(gt.Get('Hello')).toBe('Hi');
        });

        it.concurrent('applies sprintf formatting', ({ expect }) => {
            const gt = new Gettext(enUS);
            expect(gt.Get('Hello %s', 'World')).toBe('Hi World');
        });

        it.concurrent(
            'returns original when no translation found',
            ({ expect }) => {
                const gt = new Gettext(enUS);
                expect(gt.Get('Goodbye')).toBe('Goodbye');
            },
        );
    });

    describe.concurrent('GetC()', () => {
        it.concurrent(
            'returns translated message for context',
            ({ expect }) => {
                const gt = new Gettext(enUS);
                expect(gt.GetC('greeting', 'Hello')).toBe('Hey');
            },
        );

        it.concurrent(
            'returns original when no context matches',
            ({ expect }) => {
                const gt = new Gettext(enUS);
                expect(gt.GetC('unknown', 'Hello')).toBe('Hello');
            },
        );
    });

    describe.concurrent('GetD()', () => {
        it.concurrent('returns translated message for domain', ({ expect }) => {
            const gt = new Gettext(enUS);
            expect(gt.GetD('app', 'Hello')).toBe('Howdy');
        });

        it.concurrent(
            'returns original when domain does not match',
            ({ expect }) => {
                const gt = new Gettext(enUS);
                expect(gt.GetD('unknown_domain', 'Hello')).toBe('Hello');
            },
        );
    });

    describe.concurrent('GetDC()', () => {
        it.concurrent(
            'returns translated message for domain and context',
            ({ expect }) => {
                const gt = new Gettext(enUS);
                expect(gt.GetDC('app', 'greeting', 'Hello')).toBe('Yo');
            },
        );
    });

    describe.concurrent('GetN()', () => {
        it.concurrent('returns singular translation for n=1', ({ expect }) => {
            const gt = new Gettext(enUS);
            expect(gt.GetN('%d item', '%d items', 1, 1)).toBe('1 item');
        });

        it.concurrent('returns plural translation for n>1', ({ expect }) => {
            const gt = new Gettext(enUS);
            expect(gt.GetN('%d item', '%d items', 5, 5)).toBe('5 items');
        });

        it.concurrent('returns plural translation for n=0', ({ expect }) => {
            const gt = new Gettext(enUS);
            expect(gt.GetN('%d item', '%d items', 0, 0)).toBe('0 items');
        });

        it.concurrent(
            'falls back to original plural when no translation',
            ({ expect }) => {
                const gt = new Gettext(enUS);
                expect(gt.GetN('%d thing', '%d things', 5, 5)).toBe('5 things');
            },
        );

        it.concurrent(
            'falls back to original singular when no translation and n=1',
            ({ expect }) => {
                const gt = new Gettext(enUS);
                expect(gt.GetN('%d thing', '%d things', 1, 1)).toBe('1 thing');
            },
        );
    });

    describe.concurrent('GetCN()', () => {
        it.concurrent(
            'returns plural translation for context',
            ({ expect }) => {
                const gt = new Gettext(enUS);
                expect(gt.GetCN('cart', '%d item', '%d items', 5, 5)).toBe(
                    '5 cart items',
                );
            },
        );
    });

    describe.concurrent('GetDN()', () => {
        it.concurrent('returns plural translation for domain', ({ expect }) => {
            const gt = new Gettext(enUS);
            expect(gt.GetDN('shop', '%d item', '%d items', 5, 5)).toBe(
                '5 shop items',
            );
        });
    });

    describe.concurrent('GetDCN()', () => {
        it.concurrent(
            'returns plural translation for domain and context',
            ({ expect }) => {
                const gt = new Gettext(enUS);
                expect(
                    gt.GetDCN('shop', 'cart', '%d item', '%d items', 5, 5),
                ).toBe('5 shop cart items');
            },
        );
    });

    describe.concurrent('different locale plural rules', () => {
        it.concurrent('uses French plural rules (n>1)', ({ expect }) => {
            const gt = new Gettext(frFR);
            expect(gt.GetN('%d item', '%d items', 0, 0)).toBe('0 article');
            expect(gt.GetN('%d item', '%d items', 1, 1)).toBe('1 article');
            expect(gt.GetN('%d item', '%d items', 2, 2)).toBe('2 articles');
        });
    });

    describe.concurrent('empty locale', () => {
        it.concurrent(
            'returns original message when locale has no messages',
            ({ expect }) => {
                const gt = new Gettext({
                    ...enUS,
                    messages: [],
                });
                expect(gt.Get('Hello')).toBe('Hello');
            },
        );
    });
});
