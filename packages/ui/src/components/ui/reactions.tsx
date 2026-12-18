import { reactionShortcode, reactionValue } from '@busypeople/lib/emoji/custom';
import { Emoji } from '@busypeople/ui/components/emoji';
import { EmojiPicker } from '@busypeople/ui/components/emoji-picker';
import useAPI from '@busypeople/ui/hooks/api/use';
import useEmoji from '@busypeople/ui/hooks/emoji/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import {
    useMemberName,
    useMembers,
} from '@busypeople/ui/hooks/members/use-member';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import useWorkspaceState from '@busypeople/ui/hooks/workspace/use-state';
import { cn } from '@busypeople/ui/lib/utils';

import { SmilePlus } from 'lucide-react';

/**
 * A reaction's emoji, as the catalog draws it when it knows it: a custom
 * one (`:shortcode:`) as its image, as text when it's not a live one.
 */
function ReactionEmoji({ value }: { value: string }) {
    const catalog = useEmoji()?.catalog;
    const code = reactionShortcode(value);
    const known = code
        ? catalog?.fromShortcode(code)
        : catalog?.fromNative(value);
    return known && (!code || known.group === 'custom') ? (
        <Emoji emoji={known} />
    ) : (
        <span>{value}</span>
    );
}

/** One emoji and who reacted with it. */
interface IReaction {
    emoji: string;
    users: string[];
}

interface IReactionsProps {
    /** The user may react (else the chips only show). */
    canReact: boolean;
    /**
     * The picker offers the workspace's custom emoji (not in private
     * chats: their reactions are encrypted, the server can't check them).
     */
    custom?: boolean;
    /** The user's id: their reactions stand out. */
    me: string;
    /** Adds or removes the user's reaction. */
    onToggle: (emoji: string, on: boolean) => void;
    /** The reactions, as the server lists them. */
    reactions?: IReaction[] | null;
}

/**
 * Reactions to a chat message or a comment: a chip per emoji with its
 * count, the user's own highlighted, who reacted on hover. A chip adds or
 * removes the user's reaction; the last button picks another emoji, a
 * custom one too unless `custom` is off.
 */
function Reactions({
    canReact: allowed,
    custom = true,
    me,
    onToggle,
    reactions,
}: IReactionsProps) {
    const { __, locale } = useI18N();
    // A read-only workspace: the reactions show, none is added or removed.
    const { readOnly } = useWorkspaceState();
    const canReact = allowed && !readOnly;
    const memberName = useMemberName();
    const { workspaces: api } = useAPI();
    const { workspace } = useWorkspace();
    const list = reactions ?? [];
    const members = useMembers(
        api,
        workspace?.id,
        list.flatMap((r) => r.users),
    );
    if (list.length === 0) return null;

    const and = new Intl.ListFormat(locale?.code?.replace('_', '-'), {
        type: 'conjunction',
    });
    const names = (users: string[]) =>
        and.format(
            users.map((u) => (u === me ? __('you') : memberName(members[u]))),
        );

    return (
        <div
            className={cn('flex', 'flex-wrap', 'gap-1', 'pt-1')}
            data-slot="reactions"
        >
            {list.map((r) => {
                const mine = r.users.includes(me);
                const who = __(
                    '%1$s reacted with %2$s',
                    names(r.users),
                    r.emoji,
                );
                return (
                    <button
                        aria-label={who}
                        aria-pressed={mine}
                        className={cn(
                            'border',
                            'flex',
                            'gap-1',
                            'h-6',
                            'items-center',
                            'px-1.5',
                            'rounded-full',
                            'tabular-nums',
                            'text-xs',

                            canReact && 'cursor-pointer',
                            mine && 'bg-primary/10',
                            mine && 'border-primary/60',
                            !mine && 'bg-muted/40',
                            !mine && canReact && 'hover:border-foreground/40',
                        )}
                        disabled={!canReact}
                        key={r.emoji}
                        title={who}
                        type="button"
                        onClick={() => onToggle(r.emoji, !mine)}
                    >
                        <span className={cn('text-sm')}>
                            <ReactionEmoji value={r.emoji} />
                        </span>
                        {r.users.length}
                    </button>
                );
            })}
            {canReact && (
                <EmojiPicker
                    custom={custom}
                    side="top"
                    onPick={(e) => {
                        const value = reactionValue(e);
                        if (value) onToggle(value, true);
                    }}
                >
                    <button
                        aria-label={__('Add a reaction')}
                        className={cn(
                            'border',
                            'cursor-pointer',
                            'flex',
                            'h-6',
                            'hover:border-foreground/40',
                            'items-center',
                            'px-1.5',
                            'rounded-full',
                            'text-muted-foreground',
                        )}
                        title={__('Add a reaction')}
                        type="button"
                    >
                        <SmilePlus className={cn('size-3.5')} />
                    </button>
                </EmojiPicker>
            )}
        </div>
    );
}

export { type IReaction, Reactions };
