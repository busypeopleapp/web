import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';

import { useCompactPage } from '@busypeople/app/layouts/use-compact-page';
import { useProjectHref } from '@busypeople/app/pages/workspace/projects/project-tab';
import { describeError } from '@busypeople/lib/error/describe';
import { parseProjectsAccessChanged } from '@busypeople/lib/projects/groups';
import type { ProjectgroupsProjectGroupOutput } from '@busypeople/server/client/api';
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
import { Input } from '@busypeople/ui/components/input';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@busypeople/ui/components/select';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQueryPaginated from '@busypeople/ui/hooks/api/use-query-paginated';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useRealtime from '@busypeople/ui/hooks/realtime/use';
import useMissedChanges from '@busypeople/ui/hooks/realtime/use-missed-changes';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

import { Folder, FolderTree, Home, Lock, Rows3, Users } from 'lucide-react';

const PAGE_SIZE = 50;
// The groups offered by the filter: the first ones, by name.
const GROUPS_LIMIT = 100;

const ProjectsList = () => {
    const { __, __n, __p } = useI18N();
    const { projectGroups: groupsApi, projects: projectsApi } = useAPI();
    const { workspace } = useWorkspace();
    const { getLogger } = useLogger();

    const [searchByName, setSearchByName] = useState('');
    // Active projects by default; the archived ones on their own.
    const [archived, setArchived] = useState<'hide' | 'only'>('hide');
    // One group's projects, or those in none (`?group=<id>|none`): the
    // group page links here.
    const [params, setParams] = useSearchParams();
    const group = params.get('group') ?? '';
    const setGroup = (value: string) =>
        setParams(
            (prev) => {
                const next = new URLSearchParams(prev);
                if (value) next.set('group', value);
                else next.delete('group');
                return next;
            },
            { replace: true },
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
                    '@busypeople/app/pages/workspace/projects/list:groups',
                ).warn('failed to load project groups, no group filter', {
                    workspaceId,
                    ...describeError(err),
                });
            });
        return () => controller.abort();
    }, [getLogger, groupsApi, workspaceId]);

    // The user's projects changed: access gained or lost (a group's
    // members, a project created in a group), a project created, moved,
    // archived or unarchived. Read again from the first page.
    const [round, setRound] = useState(0);
    const { subscribe } = useRealtime();
    useEffect(() => {
        if (!workspaceId) return;
        return subscribe((frame) => {
            if (parseProjectsAccessChanged(frame, workspaceId)) {
                setRound((r) => r + 1);
                return;
            }
            const type = (frame.data as undefined | { type?: string })?.type;
            if (
                frame.type === 'project.event' &&
                frame.workspace === workspaceId &&
                (type === 'project.created' ||
                    type === 'project.deleted' ||
                    type === 'project.archived' ||
                    type === 'project.unarchived' ||
                    type === 'project.moved')
            ) {
                setRound((r) => r + 1);
            }
        });
    }, [subscribe, workspaceId]);
    useMissedChanges(() => setRound((r) => r + 1));

    const {
        done,
        error,
        items: projects,
        resetKey,
        sentinelRef,
    } = useAPIQueryPaginated(
        (range) =>
            projectsApi.projectsGet(
                workspace?.id ?? '',
                range,
                searchByName || undefined,
                archived,
                group || undefined,
            ),
        PAGE_SIZE,
        [archived, group, projectsApi, round, workspace, searchByName],
        '@busypeople/app/pages/workspace/projects/list:projects',
    );

    // Project links open the last opened project tab.
    const projectHref = useProjectHref();
    useCompactPage({
        breadcrumb: [
            { href: '/', icon: Home, label: __('Home') },
            { icon: Rows3, label: __('All projects') },
        ],
        description: __('Browse all projects in this workspace.'),
        title: __('All projects'),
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
            {error && (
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
                        {__('All projects in this workspace.')}
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <div className={cn('flex', 'flex-col', 'gap-4')}>
                        <div
                            className={cn(
                                'flex',
                                'flex-wrap',
                                'gap-3',
                                'items-center',
                            )}
                        >
                            <div
                                className={cn('flex-1', 'max-w-md', 'min-w-48')}
                            >
                                <Input
                                    clearable
                                    placeholder={__('Search by name')}
                                    type="text"
                                    value={searchByName}
                                    onChange={(e) =>
                                        setSearchByName(e.target.value)
                                    }
                                />
                            </div>
                            <Select
                                value={archived}
                                onValueChange={(v) =>
                                    setArchived(v as 'hide' | 'only')
                                }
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
                            {groups.length > 0 && (
                                <Select
                                    value={group || 'all'}
                                    onValueChange={(v) =>
                                        setGroup(v === 'all' ? '' : v)
                                    }
                                >
                                    <SelectTrigger
                                        aria-label={__('Project group')}
                                        className={cn('w-52')}
                                    >
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="all">
                                            {__('All groups')}
                                        </SelectItem>
                                        <SelectItem value="none">
                                            {__('In no group')}
                                        </SelectItem>
                                        {groups.map((g) => (
                                            <SelectItem key={g.id} value={g.id}>
                                                {g.name}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            )}
                        </div>

                        {projects.length === 0 && done ? (
                            <p
                                className={cn(
                                    'text-muted-foreground',
                                    'text-sm',
                                )}
                            >
                                {searchByName
                                    ? __('No project matches your search.')
                                    : group
                                      ? __('No project matches this group.')
                                      : archived === 'only'
                                        ? __('No archived projects.')
                                        : __('No projects yet.')}
                            </p>
                        ) : (
                            <div
                                className={cn(
                                    'max-h-[60vh]',
                                    'overflow-y-auto',
                                )}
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
                                                <div
                                                    className={cn(
                                                        'flex',
                                                        'gap-3',
                                                        'items-center',
                                                    )}
                                                >
                                                    <Icon
                                                        className={cn(
                                                            'size-5',
                                                            'text-muted-foreground',
                                                        )}
                                                        default={Folder}
                                                        lucide={p.lucide_icon}
                                                    />
                                                    <div
                                                        className={cn(
                                                            'flex',
                                                            'flex-col',
                                                        )}
                                                    >
                                                        <div
                                                            className={cn(
                                                                'flex',
                                                                'flex-wrap',
                                                                'gap-2',
                                                                'items-center',
                                                            )}
                                                        >
                                                            <span
                                                                className={cn(
                                                                    'font-medium',
                                                                    'text-sm',
                                                                )}
                                                            >
                                                                {p.name}
                                                            </span>
                                                            {p.project_group && (
                                                                <Badge
                                                                    title={__(
                                                                        'Project group',
                                                                    )}
                                                                    variant="outline"
                                                                >
                                                                    <Icon
                                                                        default={
                                                                            FolderTree
                                                                        }
                                                                        lucide={
                                                                            p
                                                                                .project_group
                                                                                .lucide_icon ??
                                                                            undefined
                                                                        }
                                                                    />
                                                                    {
                                                                        p
                                                                            .project_group
                                                                            .name
                                                                    }
                                                                </Badge>
                                                            )}
                                                        </div>
                                                        {p.description && (
                                                            <span
                                                                className={cn(
                                                                    'text-muted-foreground',
                                                                    'text-xs',
                                                                )}
                                                            >
                                                                {p.description}
                                                            </span>
                                                        )}
                                                    </div>
                                                </div>
                                                <div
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
                                                        <span
                                                            className={cn(
                                                                'flex',
                                                                'gap-1',
                                                                'items-center',
                                                            )}
                                                        >
                                                            <Lock
                                                                className={cn(
                                                                    'size-3.5',
                                                                )}
                                                            />
                                                            {__('Private')}
                                                        </span>
                                                    )}
                                                    <span
                                                        className={cn(
                                                            'flex',
                                                            'gap-1',
                                                            'items-center',
                                                        )}
                                                    >
                                                        <Users
                                                            className={cn(
                                                                'size-3.5',
                                                            )}
                                                        />
                                                        {__n(
                                                            '%1$d member',
                                                            '%1$d members',
                                                            p.members_count ||
                                                                0,
                                                            p.members_count ||
                                                                0,
                                                        )}
                                                    </span>
                                                </div>
                                            </Link>
                                        </li>
                                    ))}
                                </ul>
                                {!done && (
                                    <div
                                        className={cn('h-1')}
                                        ref={sentinelRef}
                                    />
                                )}
                            </div>
                        )}
                    </div>
                </CardContent>
            </Card>
        </div>
    );
};

export default ProjectsList;
