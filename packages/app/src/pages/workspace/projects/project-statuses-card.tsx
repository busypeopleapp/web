import { useMemo, useState } from 'react';

import { RouterLink } from '@busypeople/app/layouts/router-link';
import { groupPath } from '@busypeople/app/pages/workspace/project-groups/group-context';
import { useCurrentProject } from '@busypeople/app/pages/workspace/projects/project-context';
import {
    type IStatusesApi,
    projectStatusesApi,
} from '@busypeople/app/pages/workspace/projects/statuses-api';
import { StatusesCard } from '@busypeople/app/pages/workspace/projects/statuses-card';
import { describeError } from '@busypeople/lib/error/describe';
import { statusManagedByGroup } from '@busypeople/lib/projects/groups';
import {
    Alert,
    AlertDescription,
    AlertTitle,
} from '@busypeople/ui/components/alert';
import { Label } from '@busypeople/ui/components/label';
import { ManagedByGroupNote } from '@busypeople/ui/components/managed-by-group-note';
import { ProjectStatusesSwitchDialog } from '@busypeople/ui/components/project-statuses-change';
import { Switch } from '@busypeople/ui/components/switch';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQuery from '@busypeople/ui/hooks/api/use-query';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

/**
 * The current project's task statuses, in its settings: its own, edited
 * here, or its group's, read-only here (changed in the group's statuses).
 * In a group, those allowed switch between the two, after a preview of
 * what the switch does.
 */
export function ProjectStatusesCard({ archived }: { archived: boolean }) {
    const { __ } = useI18N();
    const { getLogger } = useLogger();
    const { projects: projectsApi } = useAPI();
    const { workspace } = useWorkspace();
    const workspaceId = workspace?.id ?? '';
    const { project, projectId, setProject, statusesRound } =
        useCurrentProject();
    const group = project.project_group;
    const inherited = project.statuses_from_group;

    const [version, setVersion] = useState(0);
    const refresh = () => setVersion((v) => v + 1);
    const { data, error } = useAPIQuery(
        () => projectsApi.projectsIdTaskStatusesGet(workspaceId, projectId),
        [
            projectsApi,
            workspaceId,
            projectId,
            inherited,
            /* effect dep */ version,
            /* effect dep */ statusesRound,
        ],
        '@busypeople/app/pages/workspace/projects/project-statuses-card:statuses',
    );
    const statuses = useMemo(() => data?.list ?? [], [data]);

    // Read the project again: whether it uses its group's statuses, and
    // whether the user may switch, changed.
    const reloadProject = () =>
        projectsApi
            .projectsIdGet(workspaceId, projectId)
            .then((res) => setProject(res.data))
            .catch((err: unknown) => {
                getLogger(
                    '@busypeople/app/pages/workspace/projects/project-statuses-card:reloadProject',
                ).debug('failed to read the project again', {
                    error: describeError(err),
                    projectId,
                });
            });

    // Its own statuses, while they are; refused because the project uses
    // its group's meanwhile, the project is read again (read-only then).
    const api = useMemo<IStatusesApi | null>(() => {
        if (archived || inherited) return null;
        const own = projectStatusesApi(projectsApi, workspaceId, projectId);
        const guard =
            <A extends unknown[], R>(write: (...args: A) => Promise<R>) =>
            async (...args: A): Promise<R> => {
                try {
                    return await write(...args);
                } catch (err) {
                    if (statusManagedByGroup(err)) void reloadProject();
                    throw err;
                }
            };
        return {
            ...own,
            create: guard(own.create),
            remove: guard(own.remove),
            update: guard(own.update),
        };
        // reloadProject follows the same project.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [archived, inherited, projectsApi, workspaceId, projectId]);

    // The switch asked for, until confirmed or cancelled.
    const [switchTo, setSwitchTo] = useState<boolean | null>(null);
    const switchStatuses = (inherit: boolean, dryRun: boolean) =>
        projectsApi.projectsIdStatusesInheritancePut(
            workspaceId,
            projectId,
            { inherit },
            dryRun || undefined,
        );
    const confirmSwitch = async () => {
        if (switchTo === null) return;
        try {
            await switchStatuses(switchTo, false);
            getLogger(
                '@busypeople/app/pages/workspace/projects/project-statuses-card:confirmSwitch',
            ).debug('statuses switched', { inherit: switchTo, projectId });
        } catch (err) {
            getLogger(
                '@busypeople/app/pages/workspace/projects/project-statuses-card:confirmSwitch',
            ).debug('failed to switch statuses', {
                error: describeError(err),
                inherit: switchTo,
                projectId,
            });
            // Archived, out of its group, or no longer allowed meanwhile.
            void reloadProject();
            throw err;
        }
        // Read again, with whether the user may still switch.
        await reloadProject();
        refresh();
    };

    const groupHref =
        group?.visible && group.slug
            ? groupPath(group.slug, 'statuses')
            : undefined;

    return (
        <>
            {error && (
                <Alert variant="destructive">
                    <AlertTitle>{__('Error')}</AlertTitle>
                    <AlertDescription>
                        {__('Failed to load task statuses.')}
                    </AlertDescription>
                </Alert>
            )}
            <StatusesCard
                api={api}
                description={__(
                    'Statuses define the directed graph of task transitions. Tasks with no status are conceptually "todo".',
                )}
                statuses={statuses}
                onChanged={refresh}
            >
                {group && (
                    <div
                        className={cn('flex', 'flex-col', 'gap-3')}
                        data-slot="project-statuses-source"
                    >
                        {inherited ? (
                            <ManagedByGroupNote
                                group={group.name}
                                href={groupHref}
                                linkComponent={RouterLink}
                            />
                        ) : (
                            <p
                                className={cn(
                                    'text-muted-foreground',
                                    'text-sm',
                                )}
                            >
                                {__(
                                    'This project uses its own statuses, not those of its group.',
                                )}
                            </p>
                        )}
                        {project.can_switch_statuses && (
                            <div
                                className={cn('flex', 'gap-2', 'items-center')}
                            >
                                <Switch
                                    checked={inherited}
                                    id="project-statuses-from-group"
                                    onCheckedChange={(next) =>
                                        setSwitchTo(next)
                                    }
                                />
                                <Label htmlFor="project-statuses-from-group">
                                    {__('Use the group’s statuses')}
                                </Label>
                            </div>
                        )}
                        <ProjectStatusesSwitchDialog
                            group={group.name}
                            inherit={switchTo}
                            loadPreview={() =>
                                switchStatuses(!!switchTo, true).then(
                                    (res) => res.data,
                                )
                            }
                            onConfirm={confirmSwitch}
                            onOpenChange={(open) => {
                                if (!open) setSwitchTo(null);
                            }}
                        />
                    </div>
                )}
            </StatusesCard>
        </>
    );
}
