import * as React from 'react';

import type { IEmoji } from '@busypeople/lib/emoji/catalog';
import { Emoji } from '@busypeople/ui/components/emoji';
import { Input } from '@busypeople/ui/components/input';
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from '@busypeople/ui/components/popover';
import EmojiContext from '@busypeople/ui/hooks/emoji/context';
import useEmoji from '@busypeople/ui/hooks/emoji/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

import { LoaderCircle } from 'lucide-react';

/** Results shown while searching. */
const SEARCH_LIMIT = 80;

interface IEmojiPickerProps {
    /** The button that opens the picker. */
    children: React.ReactElement;
    /**
     * Offers the workspace's custom emoji too, where they can be used (a
     * chat body, a reaction): off by default.
     */
    custom?: boolean;
    /** An emoji was picked; the picker closes. */
    onPick: (emoji: IEmoji) => void;
    /** Where the picker opens, next to its button. */
    side?: 'bottom' | 'left' | 'right' | 'top';
}

/** A button per emoji, with its name on hover. */
function EmojiGrid({
    emoji,
    onPick,
}: {
    emoji: readonly IEmoji[];
    onPick: (emoji: IEmoji) => void;
}) {
    return (
        <div className={cn('grid', 'grid-cols-8')} role="group">
            {emoji.map((e) => (
                <button
                    aria-label={e.label}
                    className={cn(
                        'cursor-pointer',
                        'flex',
                        'hover:bg-accent',
                        'items-center',
                        'justify-center',
                        'rounded-sm',
                        'size-8',
                        'text-xl',
                    )}
                    data-slot="emoji-option"
                    key={e.id}
                    title={e.shortcodes[0] ? `:${e.shortcodes[0]}:` : e.label}
                    type="button"
                    onClick={() => onPick(e)}
                >
                    <Emoji emoji={e} />
                </button>
            ))}
        </div>
    );
}

/**
 * Picks an emoji: a search (by name or `:shortcode:`, in the user's
 * language), else every emoji by category, the workspace's custom ones
 * last (with `custom`, with a way to their page). Enter picks the first
 * result.
 */
function EmojiPicker({
    children,
    custom = false,
    onPick,
    side = 'top',
}: IEmojiPickerProps) {
    const { __, __p } = useI18N();
    const data = useEmoji();
    const { manage } = React.useContext(EmojiContext);
    const [open, setOpen] = React.useState(false);
    const [query, setQuery] = React.useState('');

    const pick = (emoji: IEmoji) => {
        onPick(emoji);
        setOpen(false);
        setQuery('');
    };

    const searching = query.trim().replace(/^:|:$/g, '');
    const results =
        data && searching
            ? data.catalog
                  .search(searching, SEARCH_LIMIT)
                  .filter((e) => custom || e.group !== 'custom')
            : [];
    const groups = React.useMemo(() => {
        if (!data) return [];
        const byGroup = new Map<IEmoji['group'], IEmoji[]>();
        for (const e of data.catalog.all) {
            if (e.group === 'custom' && !custom) continue;
            const list = byGroup.get(e.group) ?? [];
            list.push(e);
            byGroup.set(e.group, list);
        }
        // Their section even when there are none yet: the way to add some.
        if (custom && manage && !byGroup.has('custom')) {
            byGroup.set('custom', []);
        }
        return [...byGroup.entries()];
    }, [custom, data, manage]);

    return (
        <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>{children}</PopoverTrigger>
            <PopoverContent
                align="end"
                className={cn('flex', 'flex-col', 'gap-2', 'p-2', 'w-76')}
                data-slot="emoji-picker"
                side={side}
            >
                <Input
                    aria-label={__('Search emoji')}
                    autoFocus
                    placeholder={__('Search emoji')}
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    onKeyDown={(e) => {
                        if (e.key === 'Enter' && results[0]) {
                            e.preventDefault();
                            pick(results[0]);
                        }
                    }}
                />
                <div className={cn('h-64', 'overflow-y-auto')}>
                    {!data ? (
                        <div className={cn('flex', 'justify-center', 'p-6')}>
                            <LoaderCircle
                                aria-label={__('Loading…')}
                                className={cn('animate-spin', 'size-5')}
                            />
                        </div>
                    ) : searching ? (
                        results.length > 0 ? (
                            <EmojiGrid emoji={results} onPick={pick} />
                        ) : (
                            <p
                                className={cn(
                                    'p-4',
                                    'text-center',
                                    'text-muted-foreground',
                                    'text-sm',
                                )}
                            >
                                {__('No emoji found.')}
                            </p>
                        )
                    ) : (
                        groups.map(([group, emoji]) => (
                            <section
                                className={cn('[content-visibility:auto]')}
                                key={group}
                            >
                                <h3
                                    className={cn(
                                        'bg-popover',
                                        'flex',
                                        'font-medium',
                                        'items-center',
                                        'justify-between',
                                        'px-1',
                                        'py-1',
                                        'sticky',
                                        'text-muted-foreground',
                                        'text-xs',
                                        'top-0',
                                    )}
                                >
                                    {group === 'custom'
                                        ? __('Custom')
                                        : data.groups[group]}
                                    {group === 'custom' && manage && (
                                        <button
                                            className={cn(
                                                'cursor-pointer',
                                                'font-normal',
                                                'hover:text-foreground',
                                                'hover:underline',
                                                'underline-offset-2',
                                            )}
                                            type="button"
                                            onClick={() => {
                                                setOpen(false);
                                                manage();
                                            }}
                                        >
                                            {__p('custom-emoji', 'Manage')}
                                        </button>
                                    )}
                                </h3>
                                {emoji.length > 0 ? (
                                    <EmojiGrid emoji={emoji} onPick={pick} />
                                ) : (
                                    <p
                                        className={cn(
                                            'px-1',
                                            'py-2',
                                            'text-muted-foreground',
                                            'text-xs',
                                        )}
                                    >
                                        {__('No custom emoji yet.')}
                                    </p>
                                )}
                            </section>
                        ))
                    )}
                </div>
            </PopoverContent>
        </Popover>
    );
}

export { EmojiPicker };
