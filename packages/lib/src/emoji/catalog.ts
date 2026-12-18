/**
 * An emoji to pick or show: a standard one (a Unicode character), or a
 * custom one (an image, written `:name:` in messages).
 */
export interface IEmoji {
    /** The image file of a custom emoji, loaded with the user's session. */
    file?: string;
    /** Category index (standard emoji), or `custom`. */
    group: 'custom' | number;
    /** Unique: the hexcode of a standard emoji, `custom:<name>` else. */
    id: string;
    /** Its name, in the user's language. */
    label: string;
    /** The character of a standard emoji. */
    native?: string;
    /** Sort order within its group. */
    order: number;
    /** Names typed between colons (`smile` for `:smile:`), first preferred. */
    shortcodes: string[];
    /** Words it's found by, in the user's language. */
    tags: string[];
    /** The image of a custom emoji, at a URL. */
    url?: string;
}

/** The catalog entry of a workspace's custom emoji, in shortcode order. */
export function customCatalogEmoji(
    emoji: readonly { file: string; shortcode: string }[],
): IEmoji[] {
    return emoji.map((e, order) => ({
        file: e.file,
        group: 'custom',
        id: `custom:${e.shortcode}`,
        label: e.shortcode,
        order,
        shortcodes: [e.shortcode],
        tags: [],
    }));
}

/** An entry of emojibase's `compact.json`. */
export interface IEmojibaseCompact {
    group?: number;
    hexcode: string;
    label: string;
    order?: number;
    tags?: string[];
    unicode: string;
}

/** emojibase shortcodes by hexcode (`shortcodes/<preset>.json`). */
export type EmojibaseShortcodes = Record<string, string | string[]>;

/** `:name:` in a text: a shortcode. */
const SHORTCODE = /:([a-z0-9_+-]{1,64}):/gi;

/** emojibase's "component" group (skin tones, hair): not shown alone. */
const COMPONENT_GROUP = 2;

/**
 * The standard emoji from emojibase data: the labels and tags of the
 * user's language, the shortcodes of a preset (Slack-like names with
 * `iamcal`). Skin tone variants and components are left out.
 */
export function standardEmoji(
    compact: IEmojibaseCompact[],
    shortcodes: EmojibaseShortcodes,
): IEmoji[] {
    const emoji: IEmoji[] = [];
    for (const entry of compact) {
        if (entry.group === undefined || entry.group === COMPONENT_GROUP) {
            continue;
        }
        const codes = shortcodes[entry.hexcode] ?? [];
        emoji.push({
            group: entry.group,
            id: entry.hexcode,
            label: entry.label,
            native: entry.unicode,
            order: entry.order ?? 0,
            shortcodes: Array.isArray(codes) ? codes : [codes],
            tags: entry.tags ?? [],
        });
    }
    return emoji;
}

/** The emoji one can use: standard ones, then the workspace's custom ones. */
export class EmojiCatalog {
    /** Every emoji, by group then order. */
    readonly all: readonly IEmoji[];
    private readonly byCode = new Map<string, IEmoji>();
    private readonly byNative = new Map<string, IEmoji>();

    constructor(emoji: IEmoji[]) {
        this.all = [...emoji].sort(
            (a, b) =>
                groupRank(a.group) - groupRank(b.group) || a.order - b.order,
        );
        for (const e of this.all) {
            for (const code of e.shortcodes) {
                const key = code.toLowerCase();
                if (!this.byCode.has(key)) this.byCode.set(key, e);
            }
            if (e.native) this.byNative.set(e.native, e);
        }
    }

    /** The standard emoji of a character. */
    fromNative(native: string): IEmoji | undefined {
        return this.byNative.get(native);
    }

    /** The emoji of a shortcode (`smile`, without colons). */
    fromShortcode(code: string): IEmoji | undefined {
        return this.byCode.get(code.toLowerCase());
    }

    /**
     * Emoji matching what's typed: shortcodes starting with it first,
     * then labels and tags containing it. Case and accents don't matter.
     */
    search(query: string, limit = 50): IEmoji[] {
        const q = fold(query.trim());
        if (!q) return this.all.slice(0, limit);
        const ranked: { emoji: IEmoji; rank: number }[] = [];
        for (const emoji of this.all) {
            const rank = matchRank(emoji, q);
            if (rank < Infinity) ranked.push({ emoji, rank });
        }
        // Stable sort: the catalog order breaks ties.
        return ranked
            .sort((a, b) => a.rank - b.rank)
            .slice(0, limit)
            .map((r) => r.emoji);
    }

    /** The same catalog with more emoji (the workspace's custom ones). */
    with(more: IEmoji[]): EmojiCatalog {
        return new EmojiCatalog([...this.all, ...more]);
    }
}

/**
 * Replaces the shortcodes of standard emoji by their characters, as sent
 * in messages (`:tada:` → 🎉). Unknown names and custom emoji stay as
 * typed.
 */
export function nativeShortcodes(text: string, catalog: EmojiCatalog): string {
    return text.replace(SHORTCODE, (match, code: string) => {
        return catalog.fromShortcode(code)?.native ?? match;
    });
}

// Lower case, without accents.
function fold(value: string): string {
    return value
        .normalize('NFD')
        .replace(/\p{Diacritic}/gu, '')
        .toLowerCase();
}

function groupRank(group: IEmoji['group']): number {
    return group === 'custom' ? Number.MAX_SAFE_INTEGER : group;
}

// 0: a shortcode is the query; 1: a shortcode starts with it; 2: the label
// or a tag starts with it; 3: the label contains it; Infinity: no match.
function matchRank(emoji: IEmoji, q: string): number {
    let rank = Infinity;
    for (const code of emoji.shortcodes) {
        const c = code.toLowerCase();
        if (c === q) return 0;
        if (c.startsWith(q)) rank = Math.min(rank, 1);
    }
    if (rank < Infinity) return rank;
    const label = fold(emoji.label);
    if (label.startsWith(q) || emoji.tags.some((t) => fold(t).startsWith(q))) {
        return 2;
    }
    if (label.includes(q)) return 3;
    return Infinity;
}
