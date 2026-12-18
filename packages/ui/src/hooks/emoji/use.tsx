import React from 'react';

import {
    EmojiCatalog,
    type EmojibaseShortcodes,
    type IEmojibaseCompact,
    standardEmoji,
} from '@busypeople/lib/emoji/catalog';
import EmojiContext from '@busypeople/ui/hooks/emoji/context';
import useI18N from '@busypeople/ui/hooks/i18n/use';

/** The emoji catalog, and the names of its groups. */
export interface IEmojiData {
    catalog: EmojiCatalog;
    /** Group names by index, in the user's language. */
    groups: Record<number, string>;
}

interface IEmojibaseMessages {
    groups: { message: string; order: number }[];
}

// The languages bundled; others fall back to English. Static imports, so
// each one is its own chunk, loaded on first use.
const LANGUAGES = {
    en: () =>
        Promise.all([
            import('emojibase-data/en/compact.json'),
            import('emojibase-data/en/messages.json'),
        ]),
    fr: () =>
        Promise.all([
            import('emojibase-data/fr/compact.json'),
            import('emojibase-data/fr/messages.json'),
        ]),
} as const;

const loaded = new Map<string, Promise<IEmojiData>>();
// Loaded already: available from the first render.
const ready = new Map<string, IEmojiData>();

// Loads a language's emoji once; Slack's shortcodes (iamcal) for all.
function load(language: keyof typeof LANGUAGES): Promise<IEmojiData> {
    let data = loaded.get(language);
    if (!data) {
        data = Promise.all([
            LANGUAGES[language](),
            import('emojibase-data/en/shortcodes/iamcal.json'),
        ]).then(([[compact, messages], shortcodes]) => {
            const result: IEmojiData = {
                catalog: new EmojiCatalog(
                    standardEmoji(
                        compact.default as IEmojibaseCompact[],
                        shortcodes.default as EmojibaseShortcodes,
                    ),
                ),
                groups: Object.fromEntries(
                    (messages.default as IEmojibaseMessages).groups.map((g) => [
                        g.order,
                        g.message.charAt(0).toUpperCase() + g.message.slice(1),
                    ]),
                ),
            };
            ready.set(language, result);
            return result;
        });
        // A failed load is tried again next time.
        data.catch(() => loaded.delete(language));
        loaded.set(language, data);
    }
    return data;
}

/**
 * The emoji one can use, in the user's language: the standard ones
 * (emojibase, loaded on first use), then the workspace's custom ones.
 * `null` while loading.
 */
export default function useEmoji(): IEmojiData | null {
    const { locale } = useI18N();
    const { custom } = React.useContext(EmojiContext);
    const language = locale?.language === 'fr' ? 'fr' : 'en';
    const [standard, setStandard] = React.useState<IEmojiData | null>(
        () => ready.get(language) ?? null,
    );

    // Loaded already, the same object comes back: no new render.
    React.useEffect(() => {
        let cancelled = false;
        load(language)
            .then((data) => {
                if (!cancelled) setStandard(data);
            })
            .catch(() => undefined);
        return () => {
            cancelled = true;
        };
    }, [language]);

    return React.useMemo(() => {
        if (!standard) return null;
        if (custom.length === 0) return standard;
        return { ...standard, catalog: standard.catalog.with(custom) };
    }, [custom, standard]);
}
