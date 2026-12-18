import type { ComponentProps, ReactNode, RefCallback } from 'react';

import { memberPosition } from '@busypeople/lib/members/names';
import type { ProjectsProjectMemberOutput } from '@busypeople/server/client/api';
import { Button } from '@busypeople/ui/components/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@busypeople/ui/components/card';
import { Input } from '@busypeople/ui/components/input';
import { WorkspaceUserPicker } from '@busypeople/ui/components/workspace-user-picker';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import {
    useMemberDisplayName,
    useUpdatedMembers,
} from '@busypeople/ui/hooks/members/use-member';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

import { Shield, ShieldOff, Trash2 } from 'lucide-react';

/** What the card shows of a member, as a project's members list gives it. */
export type IMembersCardMember = Pick<
    ProjectsProjectMemberOutput,
    | 'email'
    | 'first_name'
    | 'is_admin'
    | 'last_name'
    | 'nickname'
    | 'position'
    | 'title'
    | 'user_id'
>;

/** The members list of a project or of a project group. */
export interface IMembersCardProps<T extends IMembersCardMember> {
    /** The placeholder of the picker that adds a member. */
    addPlaceholder: string;
    /**
     * Whether this member can be removed here; when not, the button is
     * shown disabled (a right given elsewhere, said by `note`). Default:
     * every member.
     */
    canRemove?: (member: T) => boolean;
    /** Whether this admin can be unmade admin here. Default: every admin. */
    canRevoke?: (member: T) => boolean;
    /** The card's description, under its title. */
    description: string;
    /** Whether the loaded pages are the whole list. */
    done: boolean;
    /** Whether members can be added, removed, made or unmade admins. */
    editable: boolean;
    /** The members loaded so far. */
    members: T[];
    /** A line under the member: where their rights come from… */
    note?: (member: T) => ReactNode;
    /** Who the picker leaves out: the members already there. */
    notIn: ComponentProps<typeof WorkspaceUserPicker>['notIn'];
    /** Called with the picked user, to add them. */
    onAdd: (userId: string) => void;
    /** Called to make a member an admin. */
    onGrantAdmin: (userId: string) => void;
    /** Called to remove a member, once confirmed. */
    onRemove: (userId: string) => void;
    /** Called to unmake an admin. */
    onRevokeAdmin: (userId: string) => void;
    /** Called as the search text changes. */
    onSearchChange: (text: string) => void;
    /** The removal confirmation for a member, from their name. */
    removeMessage: (name: string, member: T) => string;
    /** Changes when the list reloads from its first page. */
    resetKey: number;
    /** The search text, as typed. */
    search: string;
    /** Whether the loaded list is a search's result. */
    searching: boolean;
    /** Loads the next page once visible. */
    sentinelRef: RefCallback<HTMLElement>;
}

/**
 * The members card of a project or of a project group: a picker to add one,
 * a search, and per member their name, position and email with the admin
 * and remove actions when `editable`.
 */
export function MembersCard<T extends IMembersCardMember>({
    addPlaceholder,
    canRemove,
    canRevoke,
    description,
    done,
    editable,
    members,
    note,
    notIn,
    onAdd,
    onGrantAdmin,
    onRemove,
    onRevokeAdmin,
    onSearchChange,
    removeMessage,
    resetKey,
    search,
    searching,
    sentinelRef,
}: IMembersCardProps<T>) {
    const { __, __n } = useI18N();
    const nameOf = useMemberDisplayName();
    const { workspace } = useWorkspace();
    // Names and positions changed since read: as they are now.
    const updated = useUpdatedMembers(workspace?.id);

    return (
        <Card>
            <CardHeader>
                <CardTitle>
                    {__n('Member', 'Members', members.length)}
                </CardTitle>
                <CardDescription>{description}</CardDescription>
            </CardHeader>
            <CardContent>
                <div className={cn('flex', 'flex-col', 'gap-4')}>
                    <div className={cn('flex', 'flex-row', 'gap-2')}>
                        {editable && (
                            <div className={cn('max-w-md')}>
                                <WorkspaceUserPicker
                                    notIn={notIn}
                                    placeholder={addPlaceholder}
                                    onPicked={(m) => onAdd(m.user_id)}
                                />
                            </div>
                        )}
                        <div className={cn('max-w-md')}>
                            <Input
                                clearable
                                placeholder={__(
                                    'Search by name, email or nickname',
                                )}
                                type="text"
                                value={search}
                                onChange={(e) => onSearchChange(e.target.value)}
                                onClear={() => onSearchChange('')}
                            />
                        </div>
                    </div>

                    {members.length === 0 && done ? (
                        <p className={cn('text-muted-foreground', 'text-sm')}>
                            {searching
                                ? __('No members matches your search.')
                                : __('No members yet.')}
                        </p>
                    ) : (
                        <div
                            className={cn('max-h-[60vh]', 'overflow-y-auto')}
                            key={resetKey}
                        >
                            <ul
                                className={cn(
                                    'flex',
                                    'flex-col',
                                    'gap-2',
                                    'pr-2',
                                )}
                            >
                                {members.map(updated).map((m) => (
                                    <li
                                        className={cn(
                                            'border',
                                            'flex',
                                            'flex-wrap',
                                            'gap-3',
                                            'items-center',
                                            'justify-between',
                                            'p-3',
                                            'rounded-md',
                                        )}
                                        key={m.user_id}
                                    >
                                        <div className={cn('flex', 'flex-col')}>
                                            <span
                                                className={cn(
                                                    'font-medium',
                                                    'text-sm',
                                                )}
                                            >
                                                {nameOf(m)}
                                            </span>
                                            {memberPosition(m) && (
                                                <span
                                                    className={cn(
                                                        'text-muted-foreground',
                                                        'text-xs',
                                                        'truncate',
                                                    )}
                                                    data-slot="member-position"
                                                    title={memberPosition(m)}
                                                >
                                                    {memberPosition(m)}
                                                </span>
                                            )}
                                            <span
                                                className={cn(
                                                    'text-muted-foreground',
                                                    'text-xs',
                                                )}
                                            >
                                                {m.email}
                                            </span>
                                            {note?.(m)}
                                        </div>
                                        {editable && (
                                            <div
                                                className={cn(
                                                    'flex',
                                                    'flex-wrap',
                                                    'gap-2',
                                                )}
                                            >
                                                {m.is_admin ? (
                                                    <Button
                                                        disabled={
                                                            canRevoke?.(m) ===
                                                            false
                                                        }
                                                        size="sm"
                                                        variant="outline"
                                                        onClick={() =>
                                                            onRevokeAdmin(
                                                                m.user_id,
                                                            )
                                                        }
                                                    >
                                                        <ShieldOff
                                                            className={cn(
                                                                'size-4',
                                                            )}
                                                        />
                                                        {__('Revoke admin')}
                                                    </Button>
                                                ) : (
                                                    <Button
                                                        size="sm"
                                                        variant="outline"
                                                        onClick={() =>
                                                            onGrantAdmin(
                                                                m.user_id,
                                                            )
                                                        }
                                                    >
                                                        <Shield
                                                            className={cn(
                                                                'size-4',
                                                            )}
                                                        />
                                                        {__('Make admin')}
                                                    </Button>
                                                )}
                                                <Button
                                                    confirmOnClick={{
                                                        message: removeMessage(
                                                            nameOf(m),
                                                            m,
                                                        ),
                                                        title: __(
                                                            'Remove member?',
                                                        ),
                                                    }}
                                                    disabled={
                                                        canRemove?.(m) === false
                                                    }
                                                    size="sm"
                                                    variant="destructive"
                                                    onClick={() =>
                                                        onRemove(m.user_id)
                                                    }
                                                >
                                                    <Trash2
                                                        className={cn('size-4')}
                                                    />
                                                    {__('Remove')}
                                                </Button>
                                            </div>
                                        )}
                                    </li>
                                ))}
                            </ul>
                            {!done && (
                                <div className={cn('h-1')} ref={sentinelRef} />
                            )}
                        </div>
                    )}
                </div>
            </CardContent>
        </Card>
    );
}
