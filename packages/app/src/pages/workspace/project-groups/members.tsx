import { useEffect, useState } from 'react';

import { useCompactPage } from '@busypeople/app/layouts/use-compact-page';
import { MembersCard } from '@busypeople/app/pages/workspace/members/members-card';
import { useCurrentGroup } from '@busypeople/app/pages/workspace/project-groups/group-context';
import { useGroupBreadcrumb } from '@busypeople/app/pages/workspace/project-groups/use-group-breadcrumb';
import { describeError } from '@busypeople/lib/error/describe';
import { memberSearchText } from '@busypeople/lib/members/search';
import {
    Alert,
    AlertDescription,
    AlertTitle,
} from '@busypeople/ui/components/alert';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQueryPaginated from '@busypeople/ui/hooks/api/use-query-paginated';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

const PAGE_SIZE = 50;
/** How long after typing stops the members are searched. */
const SEARCH_DELAY_MS = 300;

type Action = 'add' | 'grant' | 'remove' | 'revoke';

/**
 * A project group's members: searched by anyone who sees the group,
 * added, removed, made or unmade admins by its managers.
 */
const GroupMembers = () => {
    const { __, __n } = useI18N();
    const { group, groupId, reload, round } = useCurrentGroup();
    const { projectGroups: groupsApi } = useAPI();
    const { workspace } = useWorkspace();
    const { getLogger } = useLogger();

    // One search: names, email or nickname, from 3 characters, a moment
    // after typing stops.
    const [text, setText] = useState('');
    const [search, setSearch] = useState<string | undefined>(undefined);
    useEffect(() => {
        const timer = setTimeout(
            () => setSearch(memberSearchText(text)),
            SEARCH_DELAY_MS,
        );
        return () => clearTimeout(timer);
    }, [text]);
    const [actionError, setActionError] = useState<null | string>(null);

    // Read again with the group: after a change here, or heard live.
    const {
        done,
        error: membersError,
        items: members,
        resetKey,
        sentinelRef,
    } = useAPIQueryPaginated(
        (range) =>
            groupsApi.projectGroupsIdMembersGet(
                workspace?.id ?? '',
                groupId,
                range,
                search,
            ),
        PAGE_SIZE,
        [groupsApi, workspace, groupId, search, round],
        '@busypeople/app/pages/workspace/project-groups/members:members',
    );

    const groupCrumbs = useGroupBreadcrumb();
    useCompactPage({
        breadcrumb: groupCrumbs({ label: __('Members') }),
        description:
            __n(
                '%1$d admin',
                '%1$d admins',
                group.admins_count,
                group.admins_count,
            ) +
            ' · ' +
            __n(
                '%1$d member',
                '%1$d members',
                group.members_count,
                group.members_count,
            ),
        title: __('Members'),
    });

    const failures: Record<Action, string> = {
        add: __('Failed to add member.'),
        grant: __('Failed to grant admin.'),
        remove: __('Failed to remove member.'),
        revoke: __('Failed to revoke admin.'),
    };
    // Each change reads the group again: its counts, and this list.
    const change = (action: Action, userId: string) => {
        if (!workspace) return;
        setActionError(null);
        const calls = {
            add: () =>
                groupsApi.projectGroupsIdMembersUserIdPut(
                    workspace.id,
                    groupId,
                    userId,
                ),
            grant: () =>
                groupsApi.projectGroupsIdAdminsUserIdPut(
                    workspace.id,
                    groupId,
                    userId,
                ),
            remove: () =>
                groupsApi.projectGroupsIdMembersUserIdDelete(
                    workspace.id,
                    groupId,
                    userId,
                ),
            revoke: () =>
                groupsApi.projectGroupsIdAdminsUserIdDelete(
                    workspace.id,
                    groupId,
                    userId,
                ),
        };
        const logger = getLogger(
            '@busypeople/app/pages/workspace/project-groups/members:change',
        );
        calls[action]()
            .then(() => {
                logger.info('project group member changed', {
                    action,
                    groupId,
                    userId,
                });
                reload();
            })
            .catch((err: unknown) => {
                logger.debug('failed to change project group member', {
                    action,
                    error: describeError(err),
                    groupId,
                    userId,
                });
                setActionError(failures[action]);
            });
    };

    return (
        <div
            className={cn(
                'flex',
                'flex-1',
                'flex-col',
                'gap-6',
                'min-h-0',
                'w-full',
            )}
        >
            {membersError && (
                <Alert variant="destructive">
                    <AlertTitle>{__('Error')}</AlertTitle>
                    <AlertDescription>
                        {__('Failed to load the group members.')}
                    </AlertDescription>
                </Alert>
            )}
            {actionError && (
                <Alert variant="destructive">
                    <AlertTitle>{__('Error')}</AlertTitle>
                    <AlertDescription>{actionError}</AlertDescription>
                </Alert>
            )}
            <MembersCard
                addPlaceholder={__('Add member to group')}
                description={__(
                    'The members of this group. Its admins manage the group and its members.',
                )}
                done={done}
                editable={group.can_manage}
                members={members}
                notIn={{ projectGroup: groupId }}
                removeMessage={(name) =>
                    // @gettext: %s is the member name
                    __('Remove %s from this group?', name)
                }
                resetKey={resetKey}
                search={text}
                searching={Boolean(search)}
                sentinelRef={sentinelRef}
                onAdd={(userId) => change('add', userId)}
                onGrantAdmin={(userId) => change('grant', userId)}
                onRemove={(userId) => change('remove', userId)}
                onRevokeAdmin={(userId) => change('revoke', userId)}
                onSearchChange={setText}
            />
        </div>
    );
};

export default GroupMembers;
