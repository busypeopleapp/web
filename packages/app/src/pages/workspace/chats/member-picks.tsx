import { Badge } from '@busypeople/ui/components/badge';
import { User } from '@busypeople/ui/components/user';
import { WorkspaceUserPicker } from '@busypeople/ui/components/workspace-user-picker';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAuth from '@busypeople/ui/hooks/auth/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

import { X } from 'lucide-react';

interface IMemberPicksProps {
    /** Offers the bots of integrations too, not only people. */
    bots?: boolean;
    /** Shows the picked people, without changing them. */
    disabled?: boolean;
    /** Id of the search input, for its label. */
    id?: string;
    /** No more people can be added past this many. */
    max?: number;
    /** Called with the id of a bot just picked, along with `onChange`. */
    onBotPicked?: (id: string) => void;
    onChange: (next: string[]) => void;
    /** The user can pick themselves too. */
    self?: boolean;
    /** Ids of the picked people, in the order they were picked. */
    value: string[];
}

/**
 * Picks workspace members: the picked ones as removable badges, then a
 * search input to add more: people, and bots with `bots`. The user doesn't
 * pick themselves, unless `self`.
 */
export function MemberPicks({
    bots = false,
    disabled = false,
    id,
    max,
    onBotPicked,
    onChange,
    self = false,
    value,
}: IMemberPicksProps) {
    const { __ } = useI18N();
    const { workspaces: api } = useAPI();
    const { workspace } = useWorkspace();
    const { user } = useAuth();
    // Not to be picked: the user, when they can't be.
    const left = self ? undefined : user?.id;
    const full = max !== undefined && value.length >= max;

    return (
        <div className={cn('flex', 'flex-col', 'gap-2')}>
            {value.length > 0 && (
                <ul
                    aria-label={__('Picked people')}
                    className={cn('flex', 'flex-wrap', 'gap-1')}
                >
                    {value.map((userId) => (
                        <li key={userId}>
                            <Badge className={cn('pr-1')} variant="secondary">
                                <User
                                    api={api}
                                    id={userId}
                                    workspaceId={workspace?.id ?? ''}
                                />
                                {!disabled && (
                                    <button
                                        aria-label={__('Remove')}
                                        className={cn(
                                            'cursor-pointer',
                                            'hover:opacity-70',
                                            'rounded-full',
                                        )}
                                        type="button"
                                        onClick={() =>
                                            onChange(
                                                value.filter(
                                                    (v) => v !== userId,
                                                ),
                                            )
                                        }
                                    >
                                        <X className={cn('size-3')} />
                                    </button>
                                )}
                            </Badge>
                        </li>
                    ))}
                </ul>
            )}
            <WorkspaceUserPicker
                disabled={disabled || full}
                exclude={left ? [...value, left] : value}
                id={id}
                kind={bots ? undefined : 'person'}
                placeholder={
                    full ? __('No one else can be added.') : __('Add people…')
                }
                onPicked={(member) => {
                    if (
                        member.user_id !== left &&
                        !value.includes(member.user_id)
                    ) {
                        if (member.kind === 'bot')
                            onBotPicked?.(member.user_id);
                        onChange([...value, member.user_id]);
                    }
                }}
            />
        </div>
    );
}
