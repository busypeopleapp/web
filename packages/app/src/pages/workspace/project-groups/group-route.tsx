import { useCallback, useEffect, useMemo, useState } from 'react';
import { Navigate, Outlet, useLocation, useParams } from 'react-router';

import {
    CurrentGroupContext,
    type ICurrentGroup,
} from '@busypeople/app/pages/workspace/project-groups/group-context';
import { useGroupEvents } from '@busypeople/app/pages/workspace/project-groups/use-group-events';
import {
    isUUID,
    replacePathSegment,
} from '@busypeople/app/pages/workspace/projects/project-context';
import { describeError } from '@busypeople/lib/error/describe';
import { isNotFoundError } from '@busypeople/lib/error/service.error';
import {
    parseProjectMoved,
    parseProjectsAccessChanged,
} from '@busypeople/lib/projects/groups';
import type { ProjectgroupsProjectGroupWithProjectsOutput } from '@busypeople/server/client/api';
import {
    Alert,
    AlertDescription,
    AlertTitle,
} from '@busypeople/ui/components/alert';
import useAPI from '@busypeople/ui/hooks/api/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useRealtime from '@busypeople/ui/hooks/realtime/use';
import useBurst from '@busypeople/ui/hooks/realtime/use-burst';
import useMissedChanges from '@busypeople/ui/hooks/realtime/use-missed-changes';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';

import { toast } from 'sonner';

/**
 * Parent route of every project group page (`/project-groups/:groupSlug/…`):
 * loads the group from its slug, then renders the page with the group
 * available through `useCurrentGroup`.
 *
 * - A link with the group id is redirected to the same page with its slug.
 * - Changed elsewhere, or one of its members changed: read again, so every
 *   page follows; a new slug moves the URL.
 * - Deleted, or no longer visible (made private): back to the groups.
 */
const GroupRoute = () => {
    const { __ } = useI18N();
    const { groupSlug = '' } = useParams<{ groupSlug: string }>();
    const { hash, pathname, search } = useLocation();
    const { projectGroups: groupsApi } = useAPI();
    const { workspace } = useWorkspace();
    const { getLogger } = useLogger();

    // The group, and the URL slug it was loaded for.
    const [loaded, setLoaded] = useState<{
        group: ProjectgroupsProjectGroupWithProjectsOutput;
        requested: string;
    } | null>(null);
    const [error, setError] = useState<
        'deleted' | 'failed' | 'not-found' | null
    >(null);
    const [round, setRound] = useState(0);

    // The loaded group is the one of this URL: loaded for it, or the URL
    // already moved to its slug.
    const usable =
        loaded !== null &&
        (loaded.requested === groupSlug || loaded.group.slug === groupSlug);

    useEffect(() => {
        if (!workspace || usable) return;
        let cancelled = false;
        setLoaded(null);
        setError(null);
        groupsApi
            .projectGroupsBySlugSlugGet(workspace.id, groupSlug)
            .catch((err: unknown) => {
                // A link with the group id (a member's note names the group
                // by id): find the group by id, the URL then moves to its
                // slug.
                if (isNotFoundError(err) && isUUID(groupSlug)) {
                    return groupsApi.projectGroupsIdGet(
                        workspace.id,
                        groupSlug,
                    );
                }
                throw err;
            })
            .then((res) => {
                if (!cancelled) {
                    setLoaded({ group: res.data, requested: groupSlug });
                }
            })
            .catch((err: unknown) => {
                if (cancelled) return;
                getLogger(
                    '@busypeople/app/pages/workspace/project-groups/group-route:load',
                ).debug('failed to load project group', {
                    error: describeError(err),
                    notFound: isNotFoundError(err),
                    workspaceId: workspace.id,
                });
                setError(isNotFoundError(err) ? 'not-found' : 'failed');
            });
        return () => {
            cancelled = true;
        };
        // `usable` is left out: following the loaded group to its new slug
        // must not reload it.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [groupsApi, workspace, groupSlug, getLogger]);

    const group = usable ? loaded.group : null;
    const groupId = group?.id;

    const reload = useCallback(() => {
        if (!workspace || !groupId) return;
        groupsApi
            .projectGroupsIdGet(workspace.id, groupId)
            .then((res) => {
                setLoaded((l) => (l ? { ...l, group: res.data } : l));
                setRound((r) => r + 1);
            })
            .catch((err: unknown) => {
                getLogger(
                    '@busypeople/app/pages/workspace/project-groups/group-route:reload',
                ).debug('failed to reload project group', {
                    error: describeError(err),
                    groupId,
                    notFound: isNotFoundError(err),
                });
                // Made private, and the user is not a member any more.
                // Not when just deleted: said already.
                if (isNotFoundError(err)) setError((e) => e ?? 'not-found');
            });
    }, [getLogger, groupId, groupsApi, workspace]);

    const changed = useBurst(reload);
    useMissedChanges(reload);

    useGroupEvents((event) => {
        if (event.group !== groupId) return;
        if (event.type === 'project_group.deleted') {
            setError('deleted');
            return;
        }
        // Its labels and statuses: read again by their own pages only.
        if (event.type === 'labels.changed') return;
        if (event.type === 'statuses.changed') return;
        changed();
    });

    // A project moved into or out of this group, or maybe created in it (the
    // event doesn't say where; the group's members gain access to it): its
    // project list changes.
    const { subscribe } = useRealtime();
    const workspaceId = workspace?.id;
    useEffect(() => {
        if (!workspaceId || !groupId) return;
        return subscribe((frame) => {
            const move = parseProjectMoved(frame, workspaceId);
            if (move && (move.from === groupId || move.to === groupId)) {
                changed();
                return;
            }
            if (
                (parseProjectsAccessChanged(frame, workspaceId)?.gained
                    .length ?? 0) > 0
            ) {
                changed();
                return;
            }
            const type = (frame.data as undefined | { type?: string })?.type;
            if (
                frame.type === 'project.event' &&
                frame.workspace === workspaceId &&
                type === 'project.created'
            ) {
                changed();
            }
        });
    }, [changed, groupId, subscribe, workspaceId]);

    const current = useMemo<ICurrentGroup | null>(
        () =>
            group
                ? {
                      group,
                      groupId: group.id,
                      reload,
                      round,
                      setGroup: (saved) =>
                          setLoaded((l) =>
                              l
                                  ? {
                                        ...l,
                                        group: {
                                            ...saved,
                                            projects: l.group.projects,
                                        },
                                    }
                                  : l,
                          ),
                      slug: group.slug,
                  }
                : null,
        [group, reload, round],
    );

    // Said once, as the page is left.
    useEffect(() => {
        if (error === 'deleted') {
            toast(__('This project group was deleted.'));
        }
    }, [__, error]);

    if (error === 'deleted' || error === 'not-found') {
        return <Navigate replace to="/project-groups" />;
    }
    if (error) {
        return (
            <Alert variant="destructive">
                <AlertTitle>{__('Error')}</AlertTitle>
                <AlertDescription>
                    {__('Failed to load the project group.')}
                </AlertDescription>
            </Alert>
        );
    }
    if (!current) {
        return null;
    }
    // The group got a new slug: same page, slug URL.
    if (current.slug !== groupSlug) {
        return (
            <Navigate
                replace
                to={`${replacePathSegment(pathname, 1, current.slug)}${search}${hash}`}
            />
        );
    }

    return (
        <CurrentGroupContext.Provider value={current}>
            <Outlet />
        </CurrentGroupContext.Provider>
    );
};

export default GroupRoute;
