import React, { useEffect, useState } from 'react';
import { Link } from 'react-router';

import { MembersCard } from '@busypeople/app/pages/workspace/members/members-card';
import { groupPath } from '@busypeople/app/pages/workspace/project-groups/group-context';
import { MemberSourceNote } from '@busypeople/app/pages/workspace/projects/member-source-note';
import { useCurrentProject } from '@busypeople/app/pages/workspace/projects/project-context';
import { useProjectAdmin } from '@busypeople/app/pages/workspace/projects/use-project-admin';
import {
    useProjectBreadcrumb,
    useProjectPage,
} from '@busypeople/app/pages/workspace/projects/use-project-page';
import { describeError } from '@busypeople/lib/error/describe';
import { memberSearchText } from '@busypeople/lib/members/search';
import {
    canRemoveOnProject,
    canRevokeOnProject,
    inheritedRefusal,
    keepsAccessThroughGroup,
} from '@busypeople/lib/projects/groups';
import {
    Alert,
    AlertDescription,
    AlertTitle,
} from '@busypeople/ui/components/alert';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQueryPaginated from '@busypeople/ui/hooks/api/use-query-paginated';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useRealtime from '@busypeople/ui/hooks/realtime/use';
import useBurst from '@busypeople/ui/hooks/realtime/use-burst';
import useMissedChanges from '@busypeople/ui/hooks/realtime/use-missed-changes';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

const PAGE_SIZE = 50;
/** How long after typing stops the members are searched. */
const SEARCH_DELAY_MS = 300;

const ProjectMembers = () => {
    const { __, __n } = useI18N();
    const {
        project,
        projectId: id,
        setProject: setCurrentProject,
    } = useCurrentProject();
    const { projects: projectsApi } = useAPI();
    const { workspace } = useWorkspace();
    const { getLogger } = useLogger();

    const [version, setVersion] = useState(0);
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
    const [actionError, setActionError] = useState<string | null>(null);
    // As the server checks it: a workspace or project admin.
    const canEdit = useProjectAdmin(id);
    // An archived project's members can't be changed.
    const editable = canEdit && !project.archived_at;

    // After adding or removing a member: reload the list, and the project
    // for its member and admin counts.
    const refresh = () => {
        setVersion((v) => v + 1);
        if (!workspace) return;
        projectsApi
            .projectsIdGet(workspace.id, id)
            .then((res) => setCurrentProject(res.data))
            .catch((err: unknown) => {
                getLogger(
                    '@busypeople/app/pages/workspace/projects/members:refresh',
                ).warn('failed to reload project, member counts may be stale', {
                    error: describeError(err),
                    projectId: id,
                });
            });
    };

    // Members changed elsewhere (here, or through the project's group, which
    // sends `member.*`; a group deleted sends `project.updated`; a move,
    // `project.moved`): the list and
    // the counts read again.
    const changed = useBurst(refresh);
    useMissedChanges(refresh);
    const { subscribe } = useRealtime();
    const workspaceId = workspace?.id;
    useEffect(() => {
        if (!workspaceId || !id) return;
        return subscribe((frame) => {
            const data = frame.data as
                undefined | { project?: string; type?: string };
            if (
                frame.type === 'project.event' &&
                frame.workspace === workspaceId &&
                data?.project === id &&
                (data.type === 'member.added' ||
                    data.type === 'member.removed' ||
                    data.type === 'member.updated' ||
                    data.type === 'project.updated' ||
                    data.type === 'project.moved')
            ) {
                changed();
            }
        });
    }, [changed, id, subscribe, workspaceId]);

    const {
        done,
        error: membersError,
        items: members,
        resetKey,
        sentinelRef,
    } = useAPIQueryPaginated(
        (range) =>
            projectsApi.projectsIdMembersGet(
                workspace?.id ?? '',
                id ?? '',
                range,
                search,
            ),
        PAGE_SIZE,
        [projectsApi, workspace, id, search, version],
        '@busypeople/app/pages/workspace/projects/members:members',
    );

    const projectCrumbs = useProjectBreadcrumb();
    useProjectPage({
        breadcrumb: projectCrumbs({ label: __('Members') }),
        description: project
            ? __n(
                  '%1$d admin',
                  '%1$d admins',
                  project.admins_count || 0,
                  project.admins_count || 0,
              ) +
              ' · ' +
              __n(
                  '%1$d member',
                  '%1$d members',
                  project.members_count || 0,
                  project.members_count || 0,
              )
            : null,
        title: __('Members'),
    });

    const addMember = (userId: string) => {
        if (!workspace || !id) {
            return;
        }
        setActionError(null);
        setInherited(null);
        projectsApi
            .projectsIdMembersUserIdPut(workspace.id, id, userId)
            .then(() => {
                getLogger(
                    '@busypeople/app/pages/workspace/projects/members:addMember',
                ).info('project member added', {
                    projectId: id,
                    userId: userId,
                });
                refresh();
            })
            .catch((err: unknown) => {
                getLogger(
                    '@busypeople/app/pages/workspace/projects/members:addMember',
                ).debug('failed to add project member', {
                    error: describeError(err),
                    projectId: id,
                    userId: userId,
                });
                setActionError(__('Failed to add member.'));
            });
    };
    // A right the project's group gives: changed in the group, said so with
    // a link to it.
    const [inherited, setInherited] =
        useState<ReturnType<typeof inheritedRefusal>>(null);
    const showInherited = (err: unknown) => {
        const refusal = inheritedRefusal(err);
        setInherited(refusal);
        return refusal !== null;
    };
    const removeMember = (userId: string) => {
        if (!workspace || !id) {
            return;
        }
        setActionError(null);
        setInherited(null);
        projectsApi
            .projectsIdMembersUserIdDelete(workspace.id, id, userId)
            .then(() => {
                getLogger(
                    '@busypeople/app/pages/workspace/projects/members:removeMember',
                ).info('project member removed', {
                    projectId: id,
                    userId: userId,
                });
                refresh();
            })
            .catch((err: unknown) => {
                getLogger(
                    '@busypeople/app/pages/workspace/projects/members:removeMember',
                ).debug('failed to remove project member', {
                    error: describeError(err),
                    projectId: id,
                    userId: userId,
                });
                if (!showInherited(err)) {
                    setActionError(__('Failed to remove member.'));
                }
            });
    };
    const grantAdmin = (userId: string) => {
        if (!workspace || !id) {
            return;
        }
        setActionError(null);
        setInherited(null);
        projectsApi
            .projectsIdAdminsUserIdPut(workspace.id, id, userId)
            .then(() => {
                getLogger(
                    '@busypeople/app/pages/workspace/projects/members:grantAdmin',
                ).info('project admin granted', {
                    projectId: id,
                    userId: userId,
                });
                refresh();
            })
            .catch((err: unknown) => {
                getLogger(
                    '@busypeople/app/pages/workspace/projects/members:grantAdmin',
                ).debug('failed to grant project admin', {
                    error: describeError(err),
                    projectId: id,
                    userId: userId,
                });
                setActionError(__('Failed to grant admin.'));
            });
    };
    const revokeAdmin = (userId: string) => {
        if (!workspace || !id) {
            return;
        }
        setActionError(null);
        setInherited(null);
        projectsApi
            .projectsIdAdminsUserIdDelete(workspace.id, id, userId)
            .then(() => {
                getLogger(
                    '@busypeople/app/pages/workspace/projects/members:revokeAdmin',
                ).info('project admin revoked', {
                    projectId: id,
                    userId: userId,
                });
                refresh();
            })
            .catch((err: unknown) => {
                getLogger(
                    '@busypeople/app/pages/workspace/projects/members:revokeAdmin',
                ).debug('failed to revoke project admin', {
                    error: describeError(err),
                    projectId: id,
                    userId: userId,
                });
                if (!showInherited(err)) {
                    setActionError(__('Failed to revoke admin.'));
                }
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
                        {__('Failed to load project members.')}
                    </AlertDescription>
                </Alert>
            )}
            {inherited && (
                <Alert variant="destructive">
                    <AlertTitle>
                        {inherited.right === 'admin'
                            ? __(
                                  'This admin right comes from the project group',
                              )
                            : __(
                                  'This membership comes from the project group',
                              )}
                    </AlertTitle>
                    <AlertDescription>
                        <span>
                            {__('Change it in the group’s members.')}{' '}
                            {inherited.group && (
                                <Link
                                    className={cn('font-medium', 'underline')}
                                    to={groupPath(
                                        inherited.group.id,
                                        'members',
                                    )}
                                >
                                    {inherited.group.name}
                                </Link>
                            )}
                        </span>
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
                addPlaceholder={__('Add member to project')}
                canRemove={canRemoveOnProject}
                canRevoke={canRevokeOnProject}
                description={__('All users with access to this project.')}
                done={done}
                editable={editable}
                members={members}
                note={(m) => <MemberSourceNote member={m} />}
                notIn={{ project: id }}
                removeMessage={(name, m) =>
                    keepsAccessThroughGroup(m) && m.member_via.group
                        ? __(
                              // @gettext: %1$s is the member name, %2$s the project group
                              'Remove %1$s from this project’s own members? They stay a member through the group %2$s.',
                              name,
                              m.member_via.group.name,
                          )
                        : // @gettext: %s is the member name
                          __('Remove %s from this project?', name)
                }
                resetKey={resetKey}
                search={text}
                searching={Boolean(search)}
                sentinelRef={sentinelRef}
                onAdd={addMember}
                onGrantAdmin={grantAdmin}
                onRemove={removeMember}
                onRevokeAdmin={revokeAdmin}
                onSearchChange={setText}
            />
        </div>
    );
};

export default ProjectMembers;
