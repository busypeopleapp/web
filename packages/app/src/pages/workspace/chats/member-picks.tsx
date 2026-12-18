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
    /** Id of the search input, for its label. */
    id?: string;
    /** No more people can be added past this many. */
    max?: number;
    onChange: (next: string[]) => void;
    /** Ids of the picked people, in the order they were picked. */
    value: string[];
}

/**
 * Picks workspace members: the picked ones as removable badges, then a
 * search input to add more. The user doesn't pick themselves.
 */
export function MemberPicks({ id, max, onChange, value }: IMemberPicksProps) {
    const { __ } = useI18N();
    const { workspaces: api } = useAPI();
    const { workspace } = useWorkspace();
    const { user } = useAuth();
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
                                            value.filter((v) => v !== userId),
                                        )
                                    }
                                >
                                    <X className={cn('size-3')} />
                                </button>
                            </Badge>
                        </li>
                    ))}
                </ul>
            )}
            <WorkspaceUserPicker
                disabled={full}
                exclude={user ? [...value, user.id] : value}
                id={id}
                kind="person"
                placeholder={
                    full ? __('No one else can be added.') : __('Add people…')
                }
                onPicked={(member) => {
                    if (
                        member.user_id !== user?.id &&
                        !value.includes(member.user_id)
                    ) {
                        onChange([...value, member.user_id]);
                    }
                }}
            />
        </div>
    );
}
