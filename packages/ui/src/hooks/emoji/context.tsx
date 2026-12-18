import React from 'react';

import type { IEmoji } from '@busypeople/lib/emoji/catalog';
import type {
    ICustomEmoji,
    IWorkspaceEmojiFrame,
} from '@busypeople/lib/emoji/custom';
import defaultValue from '@busypeople/ui/hooks/emoji/default';

export interface IEmojiValue {
    /**
     * Applies a change made here (an emoji added or deleted, from the
     * server's answer) without waiting for its realtime frame.
     */
    apply: (change: IWorkspaceEmojiFrame) => void;
    /** The workspace's custom emoji, added after the standard ones. */
    custom: IEmoji[];
    /**
     * The workspace's custom emoji by shortcode, with who added them and
     * when; `null` while loading (or with no provider).
     */
    list: null | readonly ICustomEmoji[];
    /** Opens the page of the workspace's custom emoji, when there is one. */
    manage?: () => void;
}

const EmojiContext = React.createContext<IEmojiValue>(defaultValue);
EmojiContext.displayName = '@busypeople/ui/emoji';

export default EmojiContext;
