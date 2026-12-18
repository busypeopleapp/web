import * as React from 'react';

import { Emoji } from '@busypeople/ui/components/emoji';
import useEmoji from '@busypeople/ui/hooks/emoji/use';

/**
 * Draws a `:shortcode:` left in a text: its emoji when it names one (a
 * standard one, or a live custom one of the workspace), `null` otherwise
 * (shown as typed).
 */
export default function useShortcodeEmoji(): (code: string) => React.ReactNode {
    const data = useEmoji();
    return React.useCallback(
        (code: string) => {
            const e = data?.catalog.fromShortcode(code);
            return e ? <Emoji emoji={e} /> : null;
        },
        [data],
    );
}
