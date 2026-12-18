import React from 'react';

import EmojiContext, {
    type IEmojiValue,
} from '@busypeople/ui/hooks/emoji/context';

/**
 * The workspace's custom emoji (`null` while read), and how to apply a
 * change made here before its frame comes.
 */
export default function useCustomEmoji(): IEmojiValue {
    return React.useContext(EmojiContext);
}
