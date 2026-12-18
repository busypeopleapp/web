import * as React from 'react';

import type { IEmoji } from '@busypeople/lib/emoji/catalog';
import { splitShortcodes } from '@busypeople/lib/emoji/custom';
import useCustomEmoji from '@busypeople/ui/hooks/emoji/use-custom';
import useEmojiImageURL from '@busypeople/ui/hooks/emoji/use-image-url';
import useShortcodeEmoji from '@busypeople/ui/hooks/emoji/use-shortcode';
import { cn } from '@busypeople/ui/lib/utils';

interface IEmojiProps {
    className?: string;
    emoji: IEmoji;
}

/**
 * One emoji: its character, or the image of a custom one (`:shortcode:`
 * its alt text and tooltip, and its text while the image loads or if it
 * can't), named by its label for screen readers.
 */
function Emoji({ className, emoji }: IEmojiProps) {
    if (emoji.url) {
        return (
            <EmojiImage className={className} emoji={emoji} url={emoji.url} />
        );
    }
    if (emoji.file) {
        return <CustomEmoji className={className} emoji={emoji} />;
    }
    return (
        <span
            aria-label={emoji.label}
            className={cn(className)}
            data-slot="emoji"
            role="img"
        >
            {emoji.native}
        </span>
    );
}

// A custom emoji's image, read with the user's session.
function CustomEmoji({ className, emoji }: IEmojiProps) {
    const { url } = useEmojiImageURL(emoji.file);
    if (!url) {
        return (
            <span className={cn(className)} data-slot="emoji">
                {shortcodeOf(emoji)}
            </span>
        );
    }
    return <EmojiImage className={className} emoji={emoji} url={url} />;
}

function EmojiImage({ className, emoji, url }: IEmojiProps & { url: string }) {
    const code = shortcodeOf(emoji);
    return (
        <img
            alt={code}
            className={cn(
                'align-text-bottom',
                'inline-block',
                'object-contain',
                'size-[1.25em]',

                className,
            )}
            data-slot="emoji"
            src={url}
            title={code}
        />
    );
}

// `:shortcode:`, as written.
function shortcodeOf(emoji: IEmoji): string {
    return `:${emoji.shortcodes[0] ?? emoji.label}:`;
}

/**
 * A plain text (a message shown without its Markdown) with its
 * `:shortcode:` drawn as their emoji; those in code, and those naming no
 * emoji, stay as typed. With `customOnly` (rich text written as text,
 * where a standard one is its character already), only the workspace's
 * live custom emoji are drawn.
 */
function EmojiText({
    customOnly = false,
    text,
}: {
    customOnly?: boolean;
    text: string;
}) {
    const emoji = useShortcodeEmoji();
    const { custom } = useCustomEmoji();
    const draw = (code: string) => {
        if (!customOnly) return emoji(code);
        const found = custom.find((e) => e.shortcodes[0] === code);
        return found ? <Emoji emoji={found} /> : null;
    };
    return splitShortcodes(text).map((part, i) =>
        part.shortcode === undefined ? (
            <React.Fragment key={i}>{part.text}</React.Fragment>
        ) : (
            <React.Fragment key={i}>
                {draw(part.shortcode) ?? part.text}
            </React.Fragment>
        ),
    );
}

export { Emoji, EmojiText };
