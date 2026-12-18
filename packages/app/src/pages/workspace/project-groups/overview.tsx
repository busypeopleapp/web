import { useEffect, useState } from 'react';
import { Link } from 'react-router';

import { useCompactPage } from '@busypeople/app/layouts/use-compact-page';
import {
    groupPath,
    useCurrentGroup,
} from '@busypeople/app/pages/workspace/project-groups/group-context';
import { useGroupBreadcrumb } from '@busypeople/app/pages/workspace/project-groups/use-group-breadcrumb';
import { useProjectHref } from '@busypeople/app/pages/workspace/projects/project-tab';
import { describeError } from '@busypeople/lib/error/describe';
import {
    ProjectGroupsIdGetArchivedEnum,
    type ProjectsProjectOutput,
} from '@busypeople/server/client/api';
import {
    Alert,
    AlertDescription,
    AlertTitle,
} from '@busypeople/ui/components/alert';
import { Badge } from '@busypeople/ui/components/badge';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@busypeople/ui/components/card';
import { Icon } from '@busypeople/ui/components/icon';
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
import useWorkspaceState from '@busypeople/ui/hooks/workspace/use-state';
import { cn } from '@busypeople/ui/lib/utils';

import {
    Folder,
    FolderPlus,
    Lock,
    Pencil,
    Tags,
    Users,
    Workflow,
} from 'lucide-react';

type Archived = 'hide' | 'only';

/**
 * A project group's page: its projects, the active ones or the archived
 * ones, and the links to its members and settings.
 */
const GroupOverview = () => {
    const { __, __n, __p } = useI18N();
    const { group, groupId, round, slug } = useCurrentGroup();
    const { projectGroups: groupsApi } = useAPI();
    const { workspace } = useWorkspace();
    const { getLogger } = useLogger();
    const projectHref = useProjectHref();
    const { readOnly } = useWorkspaceState();

    // Active projects come with the group; the archived ones on demand.
    const [archived, setArchived] = useState<Archived>('hide');
    const [archivedProjects, setArchivedProjects] = useState<
        null | ProjectsProjectOutput[]
    >(null);
    const [archivedError, setArchivedError] = useState(false);
    useEffect(() => {
        if (archived !== 'only' || !workspace) return;
        let cancelled = false;
        setArchivedProjects(null);
        setArchivedError(false);
        groupsApi
            .projectGroupsIdGet(
                workspace.id,
                groupId,
                ProjectGroupsIdGetArchivedEnum.Only,
            )
            .then((res) => {
                if (!cancelled) setArchivedProjects(res.data.projects);
            })
            .catch((err: unknown) => {
                if (cancelled) return;
                getLogger(
                    '@busypeople/app/pages/workspace/project-groups/overview:archived',
                ).debug('failed to load archived projects', {
                    error: describeError(err),
                    groupId,
                });
                setArchivedError(true);
            });
        return () => {
            cancelled = true;
        };
    }, [
        archived,
        getLogger,
        groupId,
        groupsApi,
        /* effect dep */ round,
        workspace,
    ]);

    const projects = archived === 'only' ? archivedProjects : group.projects;

    const groupCrumbs = useGroupBreadcrumb();
    useCompactPage({
        actions: [
            // Its admins and workspace admins: the group preselected.
            ...(group.can_create_project && !readOnly
                ? [
                      {
                          href: `/new/project?group=${encodeURIComponent(groupId)}`,
                          icon: FolderPlus,
                          label: __('New project in this group'),
                      },
                  ]
                : []),
            {
                href: groupPath(slug, 'members'),
                icon: Users,
                label: __('Members'),
            },
            {
                href: groupPath(slug, 'labels'),
                icon: Tags,
                label: __p('labels', 'Labels'),
            },
            {
                href: groupPath(slug, 'statuses'),
                icon: Workflow,
                label: __('Task statuses'),
            },
            ...(group.can_manage
                ? [
                      {
                          href: groupPath(slug, 'admin'),
                          icon: Pencil,
                          label: __('Edit group'),
                      },
                  ]
                : []),
        ],
        breadcrumb: groupCrumbs(),
        description: group.description || null,
        title: group.name,
    });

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
            {archivedError && (
                <Alert variant="destructive">
                    <AlertTitle>{__('Error')}</AlertTitle>
                    <AlertDescription>
                        {__('Failed to load projects.')}
                    </AlertDescription>
                </Alert>
            )}
            <Card>
                <CardHeader>
                    <CardTitle>{__('Projects')}</CardTitle>
                    <CardDescription>
                        {__('The projects of this group you can see.')}
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <div className={cn('flex', 'flex-col', 'gap-4')}>
                        <Select
                            value={archived}
                            onValueChange={(v) => setArchived(v as Archived)}
                        >
                            <SelectTrigger
                                aria-label={__('Which projects')}
                                className={cn('w-44')}
                            >
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="hide">
                                    {__('Active projects')}
                                </SelectItem>
                                <SelectItem value="only">
                                    {__('Archived projects')}
                                </SelectItem>
                            </SelectContent>
                        </Select>
                        {projects?.length === 0 && (
                            <p
                                className={cn(
                                    'text-muted-foreground',
                                    'text-sm',
                                )}
                            >
                                {archived === 'only'
                                    ? __('No archived projects.')
                                    : __('No projects in this group yet.')}
                            </p>
                        )}
                        {projects && projects.length > 0 && (
                            <ul className={cn('flex', 'flex-col', 'gap-2')}>
                                {projects.map((p) => (
                                    <li key={p.id}>
                                        <Link
                                            className={cn(
                                                'border',
                                                'flex',
                                                'flex-wrap',
                                                'gap-3',
                                                'hover:bg-accent/30',
                                                'items-center',
                                                'justify-between',
                                                'p-3',
                                                'rounded-md',
                                                'transition-colors',
                                            )}
                                            to={projectHref(p)}
                                        >
                                            <span
                                                className={cn(
                                                    'flex',
                                                    'gap-3',
                                                    'items-center',
                                                    'min-w-0',
                                                )}
                                            >
                                                <Icon
                                                    className={cn(
                                                        'shrink-0',
                                                        'size-5',
                                                        'text-muted-foreground',
                                                    )}
                                                    default={Folder}
                                                    lucide={p.lucide_icon}
                                                />
                                                <span
                                                    className={cn(
                                                        'font-medium',
                                                        'text-sm',
                                                        'truncate',
                                                    )}
                                                >
                                                    {p.name}
                                                </span>
                                            </span>
                                            <span
                                                className={cn(
                                                    'flex',
                                                    'gap-3',
                                                    'items-center',
                                                    'text-muted-foreground',
                                                    'text-xs',
                                                )}
                                            >
                                                {p.archived_at && (
                                                    <Badge variant="secondary">
                                                        {__p(
                                                            'project',
                                                            'Archived',
                                                        )}
                                                    </Badge>
                                                )}
                                                {p.private && (
                                                    <Lock
                                                        aria-label={__(
                                                            'Private',
                                                        )}
                                                        className={cn(
                                                            'size-3.5',
                                                        )}
                                                    />
                                                )}
                                                {__n(
                                                    '%1$d member',
                                                    '%1$d members',
                                                    p.members_count || 0,
                                                    p.members_count || 0,
                                                )}
                                            </span>
                                        </Link>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>
                </CardContent>
            </Card>
        </div>
    );
};

export default GroupOverview;
