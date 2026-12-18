/** The form of a custom emoji's shortcode, without its colons. */
const CUSTOM_SHORTCODE = /^[a-z0-9_-]{2,32}$/;

/** The shortest and longest shortcode of a custom emoji. */
const SHORTCODE_LENGTH = { max: 32, min: 2 } as const;

/** What a custom emoji's image must be, checked before uploading it. */
const EMOJI_IMAGE = {
    /** Largest file, in bytes (256 KiB). */
    maxBytes: 256 * 1024,
    /** Largest side, in pixels. */
    maxSide: 512,
    /** Smallest side, in pixels. */
    minSide: 32,
    /** Image types taken (a GIF must not be animated). */
    types: ['image/gif', 'image/jpeg', 'image/png', 'image/webp'],
} as const;

/** Whether a shortcode (without its colons) has the form of a custom one. */
export function isValidShortcode(shortcode: string): boolean {
    return CUSTOM_SHORTCODE.test(shortcode);
}

/**
 * A shortcode from an image's file name: its name without the extension,
 * lowercased, other characters replaced by `_` (one for a run of them),
 * without `_` at its ends, cut at 32. Empty when too little is left.
 */
export function shortcodeFromFileName(fileName: string): string {
    const base = fileName.replace(/\.[^.]*$/, '');
    const code = base
        .normalize('NFKD')
        // Accents dropped: é → e.
        .replace(/[̀-ͯ]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9_-]+/g, '_')
        .replace(/_+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, SHORTCODE_LENGTH.max)
        .replace(/_+$/, '');
    return code.length >= SHORTCODE_LENGTH.min ? code : '';
}

/** What is wrong with an image picked for a custom emoji. */
export type EmojiImageProblem =
    'animated' | 'not_square' | 'too_big' | 'too_large' | 'too_small' | 'type';

/** An image picked for a custom emoji, as read in the browser. */
export interface IEmojiImage {
    /** A GIF with more than one frame. */
    animated: boolean;
    height: number;
    /** Its size, in bytes. */
    size: number;
    /** Its MIME type. */
    type: string;
    width: number;
}

/**
 * The first thing wrong with an image for a custom emoji, or `null`: its
 * type, its weight (256 KiB), its shape (square, 1 pixel apart at most),
 * its sides (32 to 512 pixels), a GIF's animation. The server checks the
 * same.
 */
export function emojiImageProblem(
    image: IEmojiImage,
): EmojiImageProblem | null {
    if (!(EMOJI_IMAGE.types as readonly string[]).includes(image.type)) {
        return 'type';
    }
    if (image.size > EMOJI_IMAGE.maxBytes) return 'too_big';
    if (Math.abs(image.width - image.height) > 1) return 'not_square';
    if (Math.min(image.width, image.height) < EMOJI_IMAGE.minSide) {
        return 'too_small';
    }
    if (Math.max(image.width, image.height) > EMOJI_IMAGE.maxSide) {
        return 'too_large';
    }
    if (image.animated) return 'animated';
    return null;
}

/** The realtime frame of a custom emoji added or deleted. */
export const WORKSPACE_EMOJI = 'workspace.emoji';

/** A custom emoji of the workspace, as listed. */
export interface ICustomEmoji {
    /** When it was added (RFC 3339). */
    created_at: string;
    /** Who added it, if still known. */
    created_by: null | string;
    /** Its image's file id. */
    file: string;
    /** Its id, unknown when it came from a frame. */
    id?: string;
    shortcode: string;
}

/** The data of a `workspace.emoji` frame. */
export interface IWorkspaceEmojiFrame {
    action: 'added' | 'deleted';
    /** An added one's. */
    created_at?: string;
    created_by?: null | string;
    file?: string;
    shortcode: string;
}

/**
 * A list of custom emoji (by shortcode) with one added or deleted: the
 * same list when nothing changes (already there, already gone, or a frame
 * without what an added one needs).
 */
export function applyEmojiChange(
    list: readonly ICustomEmoji[],
    change: IWorkspaceEmojiFrame,
): readonly ICustomEmoji[] {
    const at = list.findIndex((e) => e.shortcode === change.shortcode);
    if (change.action === 'deleted') {
        return at < 0 ? list : list.filter((_, i) => i !== at);
    }
    if (at >= 0 || !change.file || !change.created_at) return list;
    const added: ICustomEmoji = {
        created_at: change.created_at,
        created_by: change.created_by ?? null,
        file: change.file,
        shortcode: change.shortcode,
    };
    return [...list, added].sort((a, b) =>
        a.shortcode < b.shortcode ? -1 : a.shortcode > b.shortcode ? 1 : 0,
    );
}

/** A piece of plain text: text as it is, or a `:shortcode:`. */
export type ShortcodePart =
    | { shortcode: string; text: string }
    | { shortcode?: undefined; text: string };

// Code (fenced blocks, then spans), left as it is.
const CODE = /```[\s\S]*?(?:```|$)|`[^`\n]*`/g;
// `:shortcode:` not inside a word or another shortcode, as chat text reads.
const SHORTCODE_TOKEN = /(?<![\w:]):([a-z0-9_+-]{1,64}):(?![\w:])/gi;

/**
 * Splits a plain text (a message shown without its Markdown) around its
 * `:shortcode:`, those in code (between backticks) left as text. Parts in
 * order: joined, they give the text back.
 */
export function splitShortcodes(text: string): ShortcodePart[] {
    const parts: ShortcodePart[] = [];
    const pushText = (value: string) => {
        if (!value) return;
        const last = parts.at(-1);
        if (last && last.shortcode === undefined) last.text += value;
        else parts.push({ text: value });
    };
    const scan = (value: string) => {
        let at = 0;
        for (const match of value.matchAll(SHORTCODE_TOKEN)) {
            pushText(value.slice(at, match.index));
            parts.push({ shortcode: match[1]!, text: match[0] });
            at = match.index + match[0].length;
        }
        pushText(value.slice(at));
    };
    let at = 0;
    for (const code of text.matchAll(CODE)) {
        scan(text.slice(at, code.index));
        pushText(code[0]);
        at = code.index + code[0].length;
    }
    scan(text.slice(at));
    return parts;
}

/** The setting letting members add emoji and delete their own. */
const CUSTOM_EMOJI_MEMBERS = 'workspace.custom_emoji_members';

/**
 * Whether members add custom emoji (`workspace.custom_emoji_members`), off
 * until read. Admins always can.
 */
export function parseCustomEmojiMembers(
    list: { key: string; value: string }[],
): boolean {
    return (
        list.find((s) => s.key === CUSTOM_EMOJI_MEMBERS)?.value.trim() ===
        'true'
    );
}

/**
 * What reacting with an emoji sends: a standard one's character, a custom
 * one's `:shortcode:`; `null` for neither.
 */
export function reactionValue(emoji: {
    group: 'custom' | number;
    native?: string;
    shortcodes: string[];
}): null | string {
    if (emoji.native) return emoji.native;
    const code = emoji.group === 'custom' ? emoji.shortcodes[0] : undefined;
    return code ? `:${code}:` : null;
}

/**
 * The shortcode a reaction names (`:parrot:` → `parrot`), `null` for a
 * Unicode emoji.
 */
export function reactionShortcode(value: string): null | string {
    const match = /^:([a-z0-9_-]{2,32}):$/.exec(value);
    return match ? match[1]! : null;
}

// Neither a letter nor a digit: where a shortcode may start in rich text.
const WORD_CHARACTER = /[\p{L}\p{N}]/u;

/**
 * Whether a `:shortcode:` may start after this character in rich text (the
 * empty string: the start of the text): not after a letter or digit, so
 * `10:30:00` stays text. The server reads Markdown the same way.
 */
export function shortcodeMayFollow(before: string): boolean {
    return !before || !WORD_CHARACTER.test(before.slice(-1));
}

// A shortcode just closed at the end of a text.
const TYPED_SHORTCODE = /:([a-z0-9_-]{2,32}):$/;

/**
 * The shortcode just typed at the end of a text (`… :party_parrot:` →
 * `party_parrot`), when it has a custom one's form and starts where one
 * may; `null` otherwise.
 */
export function typedShortcode(text: string): null | string {
    const match = TYPED_SHORTCODE.exec(text);
    if (!match) return null;
    return shortcodeMayFollow(text.slice(0, match.index)) ? match[1]! : null;
}
