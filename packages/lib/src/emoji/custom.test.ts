import {
    customCatalogEmoji,
    EmojiCatalog,
} from '@busypeople/lib/emoji/catalog';
import {
    applyEmojiChange,
    emojiImageProblem,
    type ICustomEmoji,
    type IEmojiImage,
    isValidShortcode,
    parseCustomEmojiMembers,
    reactionShortcode,
    reactionValue,
    shortcodeFromFileName,
    shortcodeMayFollow,
    splitShortcodes,
    typedShortcode,
} from '@busypeople/lib/emoji/custom';

import { describe, it } from 'vitest';

const image = (over: Partial<IEmojiImage> = {}): IEmojiImage => ({
    animated: false,
    height: 128,
    size: 10_000,
    type: 'image/png',
    width: 128,
    ...over,
});

describe.concurrent('@busypeople/lib/emoji/custom', () => {
    it.concurrent('knows the form of a shortcode', ({ expect }) => {
        for (const ok of ['ok', 'party_parrot', 'a-b', 'x1', 'a'.repeat(32)]) {
            expect(isValidShortcode(ok)).toBe(true);
        }
        for (const bad of ['a', 'A_b', 'a b', ':ab:', 'é1', 'a'.repeat(33)]) {
            expect(isValidShortcode(bad)).toBe(false);
        }
    });

    it.concurrent('makes a shortcode of a file name', ({ expect }) => {
        expect(shortcodeFromFileName('Party Parrot.gif')).toBe('party_parrot');
        expect(shortcodeFromFileName('café-time!!.PNG')).toBe('cafe-time');
        expect(shortcodeFromFileName('__ship it__.webp')).toBe('ship_it');
        expect(shortcodeFromFileName('my.logo.v2.png')).toBe('my_logo_v2');
        expect(shortcodeFromFileName(`${'a'.repeat(31)} b.png`)).toBe(
            'a'.repeat(31),
        );
    });

    it.concurrent('leaves it empty when too little is left', ({ expect }) => {
        expect(shortcodeFromFileName('x.png')).toBe('');
        expect(shortcodeFromFileName('🎉.png')).toBe('');
        expect(shortcodeFromFileName('.png')).toBe('');
    });

    it.concurrent('takes a fitting image', ({ expect }) => {
        expect(emojiImageProblem(image())).toBeNull();
        // 1 pixel apart is still square.
        expect(emojiImageProblem(image({ height: 33, width: 32 }))).toBeNull();
        expect(
            emojiImageProblem(image({ size: 256 * 1024, type: 'image/gif' })),
        ).toBeNull();
    });

    it.concurrent('says what is wrong with an image', ({ expect }) => {
        expect(emojiImageProblem(image({ type: 'image/svg+xml' }))).toBe(
            'type',
        );
        expect(emojiImageProblem(image({ size: 256 * 1024 + 1 }))).toBe(
            'too_big',
        );
        expect(emojiImageProblem(image({ height: 64, width: 66 }))).toBe(
            'not_square',
        );
        expect(emojiImageProblem(image({ height: 31, width: 31 }))).toBe(
            'too_small',
        );
        expect(emojiImageProblem(image({ height: 513, width: 513 }))).toBe(
            'too_large',
        );
        expect(
            emojiImageProblem(image({ animated: true, type: 'image/gif' })),
        ).toBe('animated');
    });

    describe.concurrent('applyEmojiChange()', () => {
        const parrot: ICustomEmoji = {
            created_at: '2026-12-14T08:00:00Z',
            created_by: 'u1',
            file: 'f1',
            id: 'e1',
            shortcode: 'parrot',
        };
        const list = [parrot];

        it.concurrent('adds one in shortcode order', ({ expect }) => {
            const added = applyEmojiChange(list, {
                action: 'added',
                created_at: '2026-12-14T09:00:00Z',
                created_by: null,
                file: 'f2',
                shortcode: 'cat',
            });
            expect(added.map((e) => e.shortcode)).toEqual(['cat', 'parrot']);
            expect(added[0]).toEqual({
                created_at: '2026-12-14T09:00:00Z',
                created_by: null,
                file: 'f2',
                shortcode: 'cat',
            });
        });

        it.concurrent('deletes one', ({ expect }) => {
            expect(
                applyEmojiChange(list, {
                    action: 'deleted',
                    shortcode: 'parrot',
                }),
            ).toEqual([]);
        });

        it.concurrent('keeps the list when nothing changes', ({ expect }) => {
            // Added already (the response came first), or gone already.
            expect(
                applyEmojiChange(list, {
                    action: 'added',
                    created_at: 'x',
                    file: 'f9',
                    shortcode: 'parrot',
                }),
            ).toBe(list);
            expect(
                applyEmojiChange(list, { action: 'deleted', shortcode: 'x' }),
            ).toBe(list);
            // An added one without its image.
            expect(
                applyEmojiChange(list, { action: 'added', shortcode: 'x' }),
            ).toBe(list);
        });
    });

    it.concurrent('makes catalog entries of custom emoji', ({ expect }) => {
        const entries = customCatalogEmoji([
            { file: 'f2', shortcode: 'cat' },
            { file: 'f1', shortcode: 'parrot' },
        ]);
        expect(entries[1]).toEqual({
            file: 'f1',
            group: 'custom',
            id: 'custom:parrot',
            label: 'parrot',
            order: 1,
            shortcodes: ['parrot'],
            tags: [],
        });
        const catalog = new EmojiCatalog(entries);
        expect(catalog.fromShortcode('parrot')?.file).toBe('f1');
        expect(catalog.search('par').map((e) => e.id)).toEqual([
            'custom:parrot',
        ]);
    });

    describe.concurrent('splitShortcodes()', () => {
        it.concurrent('splits around shortcodes', ({ expect }) => {
            expect(splitShortcodes('Ship it :parrot: now :tada:!')).toEqual([
                { text: 'Ship it ' },
                { shortcode: 'parrot', text: ':parrot:' },
                { text: ' now ' },
                { shortcode: 'tada', text: ':tada:' },
                { text: '!' },
            ]);
        });

        it.concurrent('leaves code as text', ({ expect }) => {
            expect(splitShortcodes('`:parrot:` and :parrot:')).toEqual([
                { text: '`:parrot:` and ' },
                { shortcode: 'parrot', text: ':parrot:' },
            ]);
            expect(splitShortcodes('```\n:parrot:\n```')).toEqual([
                { text: '```\n:parrot:\n```' },
            ]);
        });

        it.concurrent('reads times and words as text', ({ expect }) => {
            for (const text of ['at 10:30:45', 'a:parrot:b', '::parrot::']) {
                expect(splitShortcodes(text)).toEqual([{ text }]);
            }
            expect(splitShortcodes('')).toEqual([]);
        });
    });
});

describe.concurrent('parseCustomEmojiMembers()', () => {
    it.concurrent('is off until set on', ({ expect }) => {
        expect(parseCustomEmojiMembers([])).toBe(false);
        expect(
            parseCustomEmojiMembers([
                { key: 'workspace.custom_emoji_members', value: 'false' },
            ]),
        ).toBe(false);
        expect(
            parseCustomEmojiMembers([
                { key: 'workspace.custom_emoji_members', value: ' true ' },
            ]),
        ).toBe(true);
    });
});

describe.concurrent('reactions', () => {
    it.concurrent('sends a character or a :shortcode:', ({ expect }) => {
        expect(
            reactionValue({ group: 3, native: '🎉', shortcodes: ['tada'] }),
        ).toBe('🎉');
        expect(
            reactionValue({ group: 'custom', shortcodes: ['party_cat'] }),
        ).toBe(':party_cat:');
        expect(reactionValue({ group: 3, shortcodes: ['x'] })).toBeNull();
    });

    it.concurrent('reads the shortcode of a reaction', ({ expect }) => {
        expect(reactionShortcode(':party_cat:')).toBe('party_cat');
        expect(reactionShortcode('🎉')).toBeNull();
        expect(reactionShortcode(':a:')).toBeNull();
        expect(reactionShortcode(':Party:')).toBeNull();
    });
});

describe.concurrent('shortcodes typed in rich text', () => {
    it.concurrent(
        'starts one only after a non-word character',
        ({ expect }) => {
            expect(shortcodeMayFollow('')).toBe(true);
            expect(shortcodeMayFollow('hello ')).toBe(true);
            expect(shortcodeMayFollow('(')).toBe(true);
            expect(shortcodeMayFollow('hello')).toBe(false);
            expect(shortcodeMayFollow('10')).toBe(false);
            expect(shortcodeMayFollow('é')).toBe(false);
        },
    );

    it.concurrent('reads the shortcode just closed', ({ expect }) => {
        expect(typedShortcode(':party_parrot:')).toBe('party_parrot');
        expect(typedShortcode('so :party-cat:')).toBe('party-cat');
        expect(typedShortcode('(:ok:')).toBe('ok');
        // After a letter or a digit: text.
        expect(typedShortcode('word:party:')).toBeNull();
        expect(typedShortcode('10:30:')).toBeNull();
        // Not a custom one's form, or not closed.
        expect(typedShortcode(':a:')).toBeNull();
        expect(typedShortcode(':Party:')).toBeNull();
        expect(typedShortcode(':party')).toBeNull();
        expect(typedShortcode(`:${'a'.repeat(33)}:`)).toBeNull();
    });
});
