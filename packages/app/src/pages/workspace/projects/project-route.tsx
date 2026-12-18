import { useEffect, useMemo, useState } from 'react';
import { Navigate, Outlet, useLocation, useParams } from 'react-router';

import { useRecordRecent } from '@busypeople/app/layouts/palette/use-recent';
import { LabelsProvider } from '@busypeople/app/pages/workspace/projects/labels/provider';
import { MilestonesProvider } from '@busypeople/app/pages/workspace/projects/milestones/provider';
import {
    CurrentProjectContext,
    type ICurrentProject,
    isUUID,
    replacePathSegment,
} from '@busypeople/app/pages/workspace/projects/project-context';
import { SprintsProvider } from '@busypeople/app/pages/workspace/projects/sprints/provider';
import { describeError } from '@busypeople/lib/error/describe';
import {
    isForbiddenError,
    isNotFoundError,
} from '@busypeople/lib/error/service.error';
import { parseProjectsAccessChanged } from '@busypeople/lib/projects/groups';
import type { ProjectsProjectOutput } from '@busypeople/server/client/api';
import {
    Alert,
    AlertDescription,
    AlertTitle,
} from '@busypeople/ui/components/alert';
import { Badge } from '@busypeople/ui/components/badge';
import useAPI from '@busypeople/ui/hooks/api/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useRealtime from '@busypeople/ui/hooks/realtime/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

import { toast } from 'sonner';

/**
 * Parent route of every project page (`/projects/:projectSlug/…`): loads the
 * project from its slug, then renders the page with the project available
 * through `useCurrentProject`.
 *
 * - A link made before slugs (`/projects/<id>/…`) is redirected to the same
 *   page with the project slug.
 * - A project saved with a new slug (see `setProject`) moves the URL to the
 *   new slug.
 * - Access lost while open (removed from the project's group, the group
 *   deleted…): back to the projects, with a notice, unless the project is
 *   still readable.
 */
const ProjectRoute = () => {
    const { __, __p } = useI18N();
    const { projectSlug = '' } = useParams<{ projectSlug: string }>();
    const { hash, pathname, search } = useLocation();
    const { projects: projectsApi } = useAPI();
    const { workspace } = useWorkspace();
    const { getLogger } = useLogger();

    // The project, and the URL slug it was loaded for.
    const [loaded, setLoaded] = useState<{
        project: ProjectsProjectOutput;
        requested: string;
    } | null>(null);
    const [error, setError] = useState<'failed' | 'lost' | 'not-found' | null>(
        null,
    );
    const [statusesRound, setStatusesRound] = useState(0);

    // The loaded project is the one of this URL: loaded for it, or the URL
    // already moved to its slug.
    const usable =
        loaded !== null &&
        (loaded.requested === projectSlug ||
            loaded.project.slug === projectSlug);

    useEffect(() => {
        if (!workspace || usable) return;
        let cancelled = false;
        setLoaded(null);
        setError(null);
        projectsApi
            .projectsBySlugSlugGet(workspace.id, projectSlug)
            .catch((err: unknown) => {
                // A link with the project id: find the project by id.
                if (isNotFoundError(err) && isUUID(projectSlug)) {
                    getLogger(
                        '@busypeople/app/pages/workspace/projects/project-route:useEffect',
                    ).debug('project slug not found, loading it by id', {
                        projectId: projectSlug,
                    });
                    return projectsApi.projectsIdGet(workspace.id, projectSlug);
                }
                throw err;
            })
            .then((res) => {
                if (!cancelled) {
                    setLoaded({ project: res.data, requested: projectSlug });
                }
            })
            .catch((err: unknown) => {
                if (cancelled) return;
                getLogger(
                    '@busypeople/app/pages/workspace/projects/project-route:useEffect',
                ).debug('failed to load project', {
                    error: describeError(err),
                    notFound: isNotFoundError(err),
                    workspaceId: workspace.id,
                });
                setError(isNotFoundError(err) ? 'not-found' : 'failed');
            });
        return () => {
            cancelled = true;
        };
        // `usable` is left out: following the loaded project to its new slug
        // must not reload it.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [projectsApi, workspace, projectSlug, getLogger]);

    const project = usable ? loaded.project : null;
    // Offered again by the palette.
    useRecordRecent(
        project
            ? {
                  href: `/projects/${encodeURIComponent(project.slug)}`,
                  id: project.id,
                  kind: 'project',
                  label: project.name,
              }
            : null,
    );

    // Archived, unarchived, changed or moved elsewhere (its group deleted…),
    // or the user's access lost: read again, so every page follows (or
    // leave, when no longer readable).
    const { subscribe } = useRealtime();
    const projectId = project?.id;
    useEffect(() => {
        if (!workspace || !projectId) return;
        return subscribe((frame) => {
            const access = parseProjectsAccessChanged(frame, workspace.id);
            if (access) {
                if (!access.lost.includes(projectId)) return;
                projectsApi
                    .projectsIdGet(workspace.id, projectId)
                    .then((res) =>
                        setLoaded((l) => (l ? { ...l, project: res.data } : l)),
                    )
                    .catch((err: unknown) => {
                        if (isNotFoundError(err) || isForbiddenError(err)) {
                            toast(
                                __(
                                    'You no longer have access to this project.',
                                ),
                            );
                            setError('lost');
                            return;
                        }
                        getLogger(
                            '@busypeople/app/pages/workspace/projects/project-route:subscribe',
                        ).debug(
                            'failed to reload a project after lost access',
                            {
                                error: describeError(err),
                                projectId,
                            },
                        );
                    });
                return;
            }
            const data = frame.data as
                undefined | { project?: string; type?: string };
            // Its statuses changed: the pages showing them read again.
            if (
                frame.type === 'project.event' &&
                frame.workspace === workspace.id &&
                data?.project === projectId &&
                data.type === 'statuses.changed'
            ) {
                setStatusesRound((r) => r + 1);
                return;
            }
            // Deleted: nothing left to show. One notice, also when the
            // user deleted it here (same id as the settings' one).
            if (
                frame.type === 'project.event' &&
                frame.workspace === workspace.id &&
                data?.project === projectId &&
                data.type === 'project.deleted'
            ) {
                toast(__('This project was deleted.'), {
                    id: `project-deleted-${projectId}`,
                });
                setError('lost');
                return;
            }
            if (
                frame.type !== 'project.event' ||
                frame.workspace !== workspace.id ||
                data?.project !== projectId ||
                (data.type !== 'project.archived' &&
                    data.type !== 'project.unarchived' &&
                    data.type !== 'project.updated' &&
                    data.type !== 'project.moved')
            ) {
                return;
            }
            projectsApi
                .projectsIdGet(workspace.id, projectId)
                .then((res) =>
                    setLoaded((l) => (l ? { ...l, project: res.data } : l)),
                )
                .catch((err: unknown) => {
                    getLogger(
                        '@busypeople/app/pages/workspace/projects/project-route:subscribe',
                    ).debug('failed to reload a changed project', {
                        error: describeError(err),
                        projectId,
                    });
                });
        });
    }, [__, getLogger, projectId, projectsApi, subscribe, workspace]);
    const current = useMemo<ICurrentProject | null>(
        () =>
            project
                ? {
                      project,
                      projectId: project.id,
                      setProject: (p: ProjectsProjectOutput) =>
                          setLoaded((l) => (l ? { ...l, project: p } : l)),
                      slug: project.slug,
                      statusesRound,
                  }
                : null,
        [project, statusesRound],
    );

    if (error === 'not-found' || error === 'lost') {
        return <Navigate replace to="/projects" />;
    }
    if (error) {
        return (
            <Alert variant="destructive">
                <AlertTitle>{__('Error')}</AlertTitle>
                <AlertDescription>
                    {__('Failed to load project.')}
                </AlertDescription>
            </Alert>
        );
    }
    if (!current) {
        return null;
    }
    // Opened by id, or the project got a new slug: same page, slug URL.
    if (current.slug !== projectSlug) {
        return (
            <Navigate
                replace
                to={`${replacePathSegment(pathname, 1, current.slug)}${search}${hash}`}
            />
        );
    }

    return (
        <CurrentProjectContext.Provider value={current}>
            {current.project.archived_at && (
                <Alert
                    className={cn('mb-4')}
                    data-slot="project-archived-banner"
                >
                    <AlertDescription
                        className={cn(
                            'flex',
                            'flex-wrap',
                            'gap-2',
                            'items-center',
                        )}
                    >
                        <Badge variant="secondary">
                            {__p('project', 'Archived')}
                        </Badge>
                        {__(
                            'This project is archived: it’s read-only. Its admins can unarchive it from its settings.',
                        )}
                    </AlertDescription>
                </Alert>
            )}
            <MilestonesProvider>
                <SprintsProvider>
                    <LabelsProvider>
                        <Outlet />
                    </LabelsProvider>
                </SprintsProvider>
            </MilestonesProvider>
        </CurrentProjectContext.Provider>
    );
};

export default ProjectRoute;
