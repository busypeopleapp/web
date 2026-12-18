import {
    EmojiCatalog,
    type IEmoji,
    nativeShortcodes,
    standardEmoji,
} from '@busypeople/lib/emoji/catalog';

import { describe, it } from 'vitest';

const standard = standardEmoji(
    [
        {
            group: 0,
            hexcode: '1F604',
            label: 'grinning face with smiling eyes',
            order: 2,
            tags: ['smile'],
            unicode: '😄',
        },
        {
            group: 0,
            hexcode: '1F600',
            label: 'grinning face',
            order: 1,
            tags: ['face'],
            unicode: '😀',
        },
        {
            group: 1,
            hexcode: '1F44D',
            label: 'pouce vers le haut',
            order: 354,
            tags: ['génial', 'oui'],
            unicode: '👍',
        },
        {
            group: 2,
            hexcode: '1F3FB',
            label: 'light skin tone',
            order: 1,
            unicode: '🏻',
        },
        { hexcode: '1F1E6', label: 'regional indicator A', unicode: '🇦' },
        {
            group: 6,
            hexcode: '1F389',
            label: 'party popper',
            order: 1500,
            tags: ['tada'],
            unicode: '🎉',
        },
    ],
    {
        '1F44D': ['+1', 'thumbsup'],
        '1F389': 'tada',
        '1F600': 'grinning',
        '1F604': 'smile',
    },
);

const parrot: IEmoji = {
    group: 'custom',
    id: 'custom:parrot',
    label: 'parrot',
    order: 0,
    shortcodes: ['parrot'],
    tags: [],
    url: 'https://example.com/parrot.gif',
};

describe('emoji catalog', () => {
    it.concurrent('builds the standard emoji, in order', ({ expect }) => {
        const catalog = new EmojiCatalog(standard);
        // Components and ungrouped entries are left out.
        expect(catalog.all.map((e) => e.native)).toEqual([
            '😀',
            '😄',
            '👍',
            '🎉',
        ]);
        expect(catalog.fromShortcode('THUMBSUP')?.native).toBe('👍');
        expect(catalog.fromNative('🎉')?.shortcodes).toEqual(['tada']);
    });

    it.concurrent('searches shortcodes, then names and tags', ({ expect }) => {
        const catalog = new EmojiCatalog(standard);
        expect(catalog.search('smile').map((e) => e.native)).toEqual(['😄']);
        expect(catalog.search('grin').map((e) => e.native)).toEqual([
            '😀',
            '😄',
        ]);
        // Accents don't matter.
        expect(catalog.search('genial').map((e) => e.native)).toEqual(['👍']);
        expect(catalog.search('+1').map((e) => e.native)).toEqual(['👍']);
        expect(catalog.search('nothing')).toEqual([]);
        expect(catalog.search('', 2)).toHaveLength(2);
    });

    it.concurrent(
        'takes custom emoji, after the standard ones',
        ({ expect }) => {
            const catalog = new EmojiCatalog(standard).with([parrot]);
            expect(catalog.all.at(-1)).toBe(parrot);
            expect(catalog.fromShortcode('parrot')).toBe(parrot);
            // Its shortcode first, then "party popper" by its name.
            expect(catalog.search('par').map((e) => e.id)).toEqual([
                'custom:parrot',
                '1F389',
            ]);
        },
    );

    it.concurrent('turns standard shortcodes into characters', ({ expect }) => {
        const catalog = new EmojiCatalog(standard).with([parrot]);
        expect(
            nativeShortcodes(
                'Bravo :tada: :parrot: :unknown: 10:30:00',
                catalog,
            ),
        ).toBe('Bravo 🎉 :parrot: :unknown: 10:30:00');
    });
});
