import type { IEmoji } from '@busypeople/lib/emoji/catalog';
import {
    isValidShortcode,
    shortcodeMayFollow,
    typedShortcode,
} from '@busypeople/lib/emoji/custom';
import { CustomEmojiView } from '@busypeople/ui/components/rich-text-editor-emoji-view';

import {
    type Content,
    Extension,
    InputRule,
    mergeAttributes,
    Node,
} from '@tiptap/core';
import { PluginKey } from '@tiptap/pm/state';
import { ReactNodeViewRenderer } from '@tiptap/react';
import { Suggestion, type SuggestionOptions } from '@tiptap/suggestion';

/** The HTML attribute holding a custom emoji's shortcode. */
const SHORTCODE_ATTR = 'data-custom-emoji';

/**
 * A custom emoji of the workspace in rich text: an inline atom holding its
 * shortcode (without colons). Drawn from the workspace's emoji, so a
 * deleted one reads `:shortcode:`. Copied as a `span` other editors read
 * back, and as `:shortcode:` in plain text.
 */
export const CustomEmoji = Node.create<{
    /** Whether the workspace has a custom emoji of this shortcode now. */
    isLive: (shortcode: string) => boolean;
}>({
    addAttributes: () => ({
        shortcode: {
            default: null,
            parseHTML: (el) => el.getAttribute(SHORTCODE_ATTR),
            renderHTML: (attrs) => ({
                [SHORTCODE_ATTR]: String(attrs.shortcode ?? ''),
            }),
        },
    }),
    addInputRules() {
        const isLive = (code: string) => this.options.isLive(code);
        return [
            // `:shortcode:` typed in full, of a live emoji, after neither a
            // letter nor a digit: the emoji (never in code: Tiptap's rules
            // don't run there).
            new InputRule({
                find: (text) => {
                    const code = typedShortcode(text);
                    if (!code || !isLive(code)) return null;
                    const typed = `:${code}:`;
                    return { index: text.length - typed.length, text: typed };
                },
                handler: ({ match, range, state }) => {
                    const code = match[0].slice(1, -1);
                    state.tr.replaceWith(
                        range.from,
                        range.to,
                        this.type.create({ shortcode: code }),
                    );
                },
            }),
        ];
    },
    addNodeView() {
        return ReactNodeViewRenderer(CustomEmojiView, { as: 'span' });
    },
    addOptions() {
        return { isLive: () => false };
    },
    atom: true,
    group: 'inline',
    inline: true,
    name: 'customEmoji',
    parseHTML() {
        return [
            {
                getAttrs: (el) =>
                    isValidShortcode(el.getAttribute(SHORTCODE_ATTR) ?? '')
                        ? null
                        : false,
                tag: `span[${SHORTCODE_ATTR}]`,
            },
        ];
    },
    renderHTML({ HTMLAttributes, node }) {
        return [
            'span',
            mergeAttributes(HTMLAttributes),
            `:${String(node.attrs.shortcode)}:`,
        ];
    },
    renderText({ node }) {
        return `:${String(node.attrs.shortcode)}:`;
    },
    selectable: true,
});

/**
 * What an emoji picked inserts in rich text: a custom one's node, a
 * standard one's character; `null` for neither.
 */
export function emojiContent(emoji: IEmoji): Content | null {
    const code = emoji.shortcodes[0];
    if (emoji.group === 'custom' && code) {
        return { attrs: { shortcode: code }, type: 'customEmoji' };
    }
    return emoji.native ?? null;
}

/** What the `:` menu needs from its host: the items and how to draw them. */
export type EmojiMenuSuggestion = Pick<
    SuggestionOptions<IEmoji>,
    'command' | 'items' | 'render'
>;

const EMOJI_MENU_KEY = new PluginKey('emojiMenu');

/**
 * `:` opens the emoji menu where a shortcode may start (not after a letter
 * or digit, not in code); its items and drawing come from the editor
 * component.
 */
export const EmojiMenu = Extension.create<{
    suggestion: EmojiMenuSuggestion | null;
}>({
    addOptions() {
        return { suggestion: null };
    },
    addProseMirrorPlugins() {
        const suggestion = this.options.suggestion;
        if (!suggestion) return [];
        return [
            Suggestion<IEmoji>({
                ...suggestion,
                allow: ({ range, state }) => {
                    const $from = state.doc.resolve(range.from);
                    if ($from.parent.type.spec.code) return false;
                    const colon = $from.nodeAfter;
                    if (colon?.marks.some((m) => m.type.spec.code)) {
                        return false;
                    }
                    const before = $from.parent.textBetween(
                        Math.max(0, $from.parentOffset - 1),
                        $from.parentOffset,
                        undefined,
                        '￼',
                    );
                    return shortcodeMayFollow(before);
                },
                allowedPrefixes: null,
                char: ':',
                editor: this.editor,
                pluginKey: EMOJI_MENU_KEY,
            }),
        ];
    },
    name: 'emojiMenu',
});
