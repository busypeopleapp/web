import {
    emojiImageProblem,
    type EmojiImageProblem,
    type IEmojiImage,
    isValidShortcode,
} from '@busypeople/lib/emoji/custom';
import { zWorkspacesEmojiShortcodePutPath } from '@busypeople/server/zod/zod.gen';

import * as z from 'zod';

/** An image picked for a custom emoji, as read in the browser. */
export interface IPickedEmojiImage extends IEmojiImage {
    /** Its bytes, sent as they are. */
    file: Blob;
    /** Its file name. */
    name: string;
}

/** What the form says, in the user's language. */
export interface IEmojiFormMessages {
    /** What is wrong with the image picked. */
    image: Record<EmojiImageProblem, string>;
    /** No image picked. */
    imageMissing: string;
    /** Not 2 to 32 lowercase letters, digits, `_` or `-`. */
    shortcodeForm: string;
    /** A standard emoji's shortcode, given that emoji's character. */
    shortcodeStandard: (native: string) => string;
    /** A custom emoji of the workspace has it. */
    shortcodeTaken: string;
}

/** What the form checks a shortcode against. */
export interface IEmojiFormChecks {
    /** The character of the standard emoji with this shortcode, or `null`. */
    standard: (shortcode: string) => null | string;
    /** A custom emoji of the workspace has it already. */
    taken: (shortcode: string) => boolean;
}

/**
 * A new custom emoji: its image (checked as the server will) and its
 * shortcode (its form, not a standard emoji's, not taken). A shortcode
 * once deleted is only known from the server's 409.
 */
export function emojiFormSchema(
    messages: IEmojiFormMessages,
    checks: IEmojiFormChecks,
) {
    return z.object({
        image: z
            .custom<IPickedEmojiImage | null>()
            .superRefine((image, ctx) => {
                if (!image) {
                    ctx.addIssue({
                        code: 'custom',
                        message: messages.imageMissing,
                    });
                    return;
                }
                const problem = emojiImageProblem(image);
                if (problem) {
                    ctx.addIssue({
                        code: 'custom',
                        message: messages.image[problem],
                    });
                }
            }),
        shortcode: zWorkspacesEmojiShortcodePutPath.shape.shortcode.superRefine(
            (shortcode, ctx) => {
                if (!isValidShortcode(shortcode)) {
                    ctx.addIssue({
                        code: 'custom',
                        message: messages.shortcodeForm,
                    });
                    return;
                }
                const native = checks.standard(shortcode);
                if (native) {
                    ctx.addIssue({
                        code: 'custom',
                        message: messages.shortcodeStandard(native),
                    });
                    return;
                }
                if (checks.taken(shortcode)) {
                    ctx.addIssue({
                        code: 'custom',
                        message: messages.shortcodeTaken,
                    });
                }
            },
        ),
    });
}
export type EmojiFormValues = z.infer<ReturnType<typeof emojiFormSchema>>;

export const emptyEmojiForm: EmojiFormValues = { image: null, shortcode: '' };
