import { Emoji } from '@busypeople/ui/components/emoji';
import useCustomEmoji from '@busypeople/ui/hooks/emoji/use-custom';
import { cn } from '@busypeople/ui/lib/utils';

import { type NodeViewProps, NodeViewWrapper } from '@tiptap/react';

/**
 * A custom emoji in rich text: its image at text height while the
 * workspace has it (its `:shortcode:` as alt text and tooltip), else its
 * `:shortcode:` as plain text (deleted, unknown, its image loading or
 * failing). Follows the workspace's emoji as frames change them.
 */
export function CustomEmojiView({ node }: NodeViewProps) {
    const code = String(node.attrs.shortcode ?? '');
    const { custom } = useCustomEmoji();
    const emoji = custom.find((e) => e.shortcodes[0] === code);
    return (
        <NodeViewWrapper
            as="span"
            className={cn(
                '[.ProseMirror-selectednode>&]:bg-accent',
                'rounded-sm',
            )}
            contentEditable={false}
            data-shortcode={code}
            data-slot="rich-text-editor-custom-emoji"
        >
            {emoji ? <Emoji emoji={emoji} /> : `:${code}:`}
        </NodeViewWrapper>
    );
}
