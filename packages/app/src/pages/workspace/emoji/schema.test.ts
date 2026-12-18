import {
    emojiFormSchema,
    type IEmojiFormMessages,
    type IPickedEmojiImage,
} from '@busypeople/app/pages/workspace/emoji/schema';

import { describe, it } from 'vitest';

const messages: IEmojiFormMessages = {
    image: {
        animated: 'animated',
        not_square: 'not_square',
        too_big: 'too_big',
        too_large: 'too_large',
        too_small: 'too_small',
        type: 'type',
    },
    imageMissing: 'missing',
    shortcodeForm: 'form',
    shortcodeStandard: (native) => `standard ${native}`,
    shortcodeTaken: 'taken',
};

const schema = emojiFormSchema(messages, {
    standard: (code) => (code === 'tada' ? '🎉' : null),
    taken: (code) => code === 'parrot',
});

const image = (over: Partial<IPickedEmojiImage> = {}): IPickedEmojiImage => ({
    animated: false,
    file: new Blob(),
    height: 64,
    name: 'party.png',
    size: 1000,
    type: 'image/png',
    width: 64,
    ...over,
});

/** The messages of the issues on a field. */
function errors(values: unknown, field: string): string[] {
    const result = schema.safeParse(values);
    if (result.success) return [];
    return result.error.issues
        .filter((i) => i.path[0] === field)
        .map((i) => i.message);
}

describe.concurrent('emojiFormSchema()', () => {
    it.concurrent('takes a good image and shortcode', ({ expect }) => {
        expect(
            schema.safeParse({ image: image(), shortcode: 'party_cat' })
                .success,
        ).toBe(true);
    });

    it.concurrent('wants an image, a good one', ({ expect }) => {
        expect(errors({ image: null, shortcode: 'x1' }, 'image')).toEqual([
            'missing',
        ]);
        expect(
            errors({ image: image({ width: 70 }), shortcode: 'x1' }, 'image'),
        ).toEqual(['not_square']);
        expect(
            errors(
                { image: image({ type: 'image/svg+xml' }), shortcode: 'x1' },
                'image',
            ),
        ).toEqual(['type']);
    });

    it.concurrent('checks the shortcode form', ({ expect }) => {
        for (const bad of [
            '',
            'a',
            'Party',
            'with space',
            'é_é',
            'a'.repeat(33),
        ]) {
            expect(
                errors({ image: image(), shortcode: bad }, 'shortcode'),
            ).toEqual(['form']);
        }
    });

    it.concurrent(
        'refuses a standard shortcode, with its emoji',
        ({ expect }) => {
            expect(
                errors({ image: image(), shortcode: 'tada' }, 'shortcode'),
            ).toEqual(['standard 🎉']);
        },
    );

    it.concurrent('refuses a shortcode taken', ({ expect }) => {
        expect(
            errors({ image: image(), shortcode: 'parrot' }, 'shortcode'),
        ).toEqual(['taken']);
    });
});
