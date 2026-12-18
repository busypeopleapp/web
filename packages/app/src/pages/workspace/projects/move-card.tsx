import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router';

import { useIsWorkspaceAdmin } from '@busypeople/app/layouts/use-workspace-admin';
import { groupPath } from '@busypeople/app/pages/workspace/project-groups/group-context';
import { useCurrentProject } from '@busypeople/app/pages/workspace/projects/project-context';
import { useProjectRole } from '@busypeople/app/pages/workspace/projects/use-project-admin';
import { describeError } from '@busypeople/lib/error/describe';
import { canMoveInto } from '@busypeople/lib/projects/groups';
import type {
    ProjectgroupsProjectGroupOutput,
    ProjectsApi,
} from '@busypeople/server/client/api';
import { Button } from '@busypeople/ui/components/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@busypeople/ui/components/card';
import {
    type IProjectMove,
    ProjectMoveDialog,
} from '@busypeople/ui/components/project-move-dialog';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@busypeople/ui/components/select';
import useAPI from '@busypeople/ui/hooks/api/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

import { FolderInput } from 'lucide-react';
import { toast } from 'sonner';

// The groups offered: the first ones, by name.
const GROUPS_LIMIT = 100;
// The Select's value for "out of its group".
const NO_GROUP = 'none';

/**
 * Moves a project: the dry run, or the move. The group goes in the body,
 * always (a missing one means no group).
 */
function moveProject(
    api: ProjectsApi,
    workspaceId: string,
    projectId: string,
    group: null | string,
    dryRun: boolean,
) {
    return api.projectsIdMovePost(
        workspaceId,
        projectId,
        { group },
        dryRun || undefined,
    );
}

/**
 * The project's group on its settings page, and moving it into another
 * group or out of its group, after a preview of who joins and leaves it.
 * Offers the groups the caller may move it into (see `canMoveInto`); an
 * archived project doesn't move.
 */
export function ProjectMoveCard() {
    const { __ } = useI18N();
    const navigate = useNavigate();
    const { project, projectId, setProject } = useCurrentProject();
    const { projectGroups: groupsApi, projects: projectsApi } = useAPI();
    const { workspace } = useWorkspace();
    const { getLogger } = useLogger();
    // As the server checks it: workspace admins by membership.
    const workspaceAdmin = useIsWorkspaceAdmin({ instanceAdmins: false });
    const role = useProjectRole(projectId, { ignoreArchived: true });
    const caller = useMemo(
        () => ({ projectAdmin: role === 'admin', workspaceAdmin }),
        [role, workspaceAdmin],
    );

    const [groups, setGroups] = useState<ProjectgroupsProjectGroupOutput[]>([]);
    const workspaceId = workspace?.id;
    useEffect(() => {
        if (!workspaceId) return;
        const controller = new AbortController();
        groupsApi
            .projectGroupsGet(workspaceId, `items=0-${GROUPS_LIMIT - 1}`, {
                signal: controller.signal,
            })
            .then((res) => setGroups(res.data.list))
            .catch((err: unknown) => {
                if (controller.signal.aborted) return;
                getLogger(
                    '@busypeople/app/pages/workspace/projects/move-card:groups',
                ).warn('failed to load project groups, no move offered', {
                    workspaceId,
                    ...describeError(err),
                });
            });
        return () => controller.abort();
    }, [getLogger, groupsApi, workspaceId]);

    const current = project.project_group;
    const archived = !!project.archived_at;
    // Where it may go: the other groups, and out of its group.
    const targets = groups.filter(
        (g) => g.id !== current?.id && canMoveInto(project, g, caller),
    );
    const canTakeOut = current !== null && canMoveInto(project, null, caller);

    const [target, setTarget] = useState('');
    const [move, setMove] = useState<IProjectMove | null>(null);
    const targetGroup = (value: string) => (value === NO_GROUP ? null : value);
    const offered =
        target === NO_GROUP ? canTakeOut : targets.some((g) => g.id === target);

    const openMove = () => {
        const to = targetGroup(target);
        setMove({
            from: current?.name ?? null,
            to: to ? (groups.find((g) => g.id === to)?.name ?? '') : null,
        });
    };

    const confirm = async () => {
        if (!workspaceId) return;
        const res = await moveProject(
            projectsApi,
            workspaceId,
            projectId,
            targetGroup(target),
            false,
        );
        setTarget('');
        if (res.data.self_loses_access) {
            toast(
                __('The project was moved. You are no longer a member of it.'),
            );
            void navigate('/projects', { replace: true });
            return;
        }
        // Every project page follows: its group, its breadcrumb.
        setProject(res.data.project);
        toast(__('The project was moved.'));
    };

    const nothingOffered = targets.length === 0 && !canTakeOut;

    return (
        <Card data-slot="project-move">
            <CardHeader>
                <CardTitle>{__('Project group')}</CardTitle>
                <CardDescription>
                    {current ? (
                        current.visible && current.slug ? (
                            <>
                                {__('This project is in the group')}{' '}
                                <Link
                                    className={cn('font-medium', 'underline')}
                                    to={groupPath(current.slug)}
                                >
                                    {current.name}
                                </Link>
                            </>
                        ) : (
                            __('This project is in the group %s', current.name)
                        )
                    ) : (
                        __('This project is in no group.')
                    )}
                </CardDescription>
            </CardHeader>
            <CardContent className={cn('flex', 'flex-col', 'gap-3')}>
                {archived ? (
                    <p className={cn('text-muted-foreground', 'text-sm')}>
                        {__('Unarchive the project to move it.')}
                    </p>
                ) : nothingOffered ? (
                    <p className={cn('text-muted-foreground', 'text-sm')}>
                        {__(
                            'There is no group you can move it into: moving a project takes an admin of its group and of the group it goes to.',
                        )}
                    </p>
                ) : (
                    <div
                        className={cn(
                            'flex',
                            'flex-wrap',
                            'gap-2',
                            'items-center',
                        )}
                    >
                        <Select value={target} onValueChange={setTarget}>
                            <SelectTrigger
                                aria-label={__('Move to')}
                                className={cn('w-64')}
                            >
                                <SelectValue placeholder={__('Move to…')} />
                            </SelectTrigger>
                            <SelectContent>
                                {targets.map((g) => (
                                    <SelectItem key={g.id} value={g.id}>
                                        {g.name}
                                    </SelectItem>
                                ))}
                                {canTakeOut && (
                                    <SelectItem value={NO_GROUP}>
                                        {__('Out of its group')}
                                    </SelectItem>
                                )}
                            </SelectContent>
                        </Select>
                        <Button
                            disabled={!offered}
                            type="button"
                            variant="outline"
                            onClick={openMove}
                        >
                            <FolderInput className={cn('size-4')} />
                            {__('Move…')}
                        </Button>
                    </div>
                )}
                <ProjectMoveDialog
                    loadPreview={() =>
                        moveProject(
                            projectsApi,
                            workspaceId ?? '',
                            projectId,
                            targetGroup(target),
                            true,
                        ).then((res) => res.data)
                    }
                    move={move}
                    onConfirm={confirm}
                    onOpenChange={(open) => {
                        if (!open) setMove(null);
                    }}
                />
            </CardContent>
        </Card>
    );
}
