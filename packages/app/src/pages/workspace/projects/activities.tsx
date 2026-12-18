import { useState } from 'react';

import ActivityItem from '@busypeople/app/pages/workspace/projects/activity-item';
import { useCurrentProject } from '@busypeople/app/pages/workspace/projects/project-context';
import {
    useProjectBreadcrumb,
    useProjectPage,
} from '@busypeople/app/pages/workspace/projects/use-project-page';
import { DateTime } from '@busypeople/lib/time/types';
import {
    Alert,
    AlertDescription,
    AlertTitle,
} from '@busypeople/ui/components/alert';
import { Button } from '@busypeople/ui/components/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@busypeople/ui/components/card';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@busypeople/ui/components/select';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQuery from '@busypeople/ui/hooks/api/use-query';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

const PAGE_SIZE = 50;

const ALL = 'all';

type Period = '24h' | '7d' | '30d' | typeof ALL;

const PERIOD_HOURS: Record<Exclude<Period, typeof ALL>, number> = {
    '7d': 7 * 24,
    '24h': 24,
    '30d': 30 * 24,
};

// Start of the period, as an RFC3339 timestamp, or undefined for all time.
const periodStart = (period: Period): string | undefined =>
    period === ALL
        ? undefined
        : (DateTime.now().minus({ hours: PERIOD_HOURS[period] }).toISO() ??
          undefined);

const ProjectActivities = () => {
    const { __, __p } = useI18N();
    const { projectId: id } = useCurrentProject();
    const { projects: projectsApi } = useAPI();
    const { workspace } = useWorkspace();
    const { getLogger } = useLogger();

    const [subject, setSubject] = useState<string>(ALL);
    // The period start is computed when the period is picked, so it does not
    // move (and refetch) on every render.
    const [period, setPeriod] = useState<{ since?: string; value: Period }>({
        value: ALL,
    });
    const [page, setPage] = useState(0);

    // Fetch one extra item: when it comes back, an older page exists.
    const start = page * PAGE_SIZE;
    const { data, error, loading } = useAPIQuery(
        () =>
            projectsApi.projectsIdActivitiesGet(
                workspace?.id ?? '',
                id ?? '',
                `items=${start}-${start + PAGE_SIZE}`,
                subject === ALL ? undefined : subject,
                undefined,
                undefined,
                period.since,
            ),
        [projectsApi, workspace, id, subject, period, start],
        '@busypeople/app/pages/workspace/projects/activities:activities',
    );
    const list = data?.list ?? [];
    const items = list.slice(0, PAGE_SIZE);
    const hasOlder = list.length > PAGE_SIZE;

    const projectCrumbs = useProjectBreadcrumb();
    useProjectPage({
        breadcrumb: projectCrumbs({ label: __('Activity') }),
        description: __('Everything that happened in this project.'),
        title: __('Activity'),
    });

    return (
        <Card>
            <CardHeader>
                <CardTitle>{__('Activity')}</CardTitle>
                <CardDescription>
                    {__('Actions of project members, newest first.')}
                </CardDescription>
            </CardHeader>
            <CardContent className={cn('flex', 'flex-col', 'gap-4')}>
                <div className={cn('flex', 'flex-wrap', 'gap-2')}>
                    <Select
                        value={subject}
                        onValueChange={(value) => {
                            getLogger(
                                '@busypeople/app/pages/workspace/projects/activities:onSubjectChange',
                            ).debug('activity subject filter changed', {
                                projectId: id,
                                subject: value,
                            });
                            setSubject(value);
                            setPage(0);
                        }}
                    >
                        <SelectTrigger
                            aria-label={__('Filter by type')}
                            className={cn('w-48')}
                        >
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value={ALL}>
                                {__('All types')}
                            </SelectItem>
                            <SelectItem value="task">{__('Tasks')}</SelectItem>
                            <SelectItem value="sub_task">
                                {__('Subtasks')}
                            </SelectItem>
                            <SelectItem value="milestone">
                                {__('Milestones')}
                            </SelectItem>
                            <SelectItem value="sprint">
                                {__('Sprints')}
                            </SelectItem>
                            <SelectItem value="label">
                                {__p('labels', 'Labels')}
                            </SelectItem>
                            <SelectItem value="member">
                                {__('Members')}
                            </SelectItem>
                            <SelectItem value="admin">
                                {__('Admins')}
                            </SelectItem>
                            <SelectItem value="project_group">
                                {__('Project group')}
                            </SelectItem>
                        </SelectContent>
                    </Select>
                    <Select
                        value={period.value}
                        onValueChange={(value) => {
                            const next = value as Period;
                            getLogger(
                                '@busypeople/app/pages/workspace/projects/activities:onPeriodChange',
                            ).debug('activity period filter changed', {
                                period: next,
                                projectId: id,
                            });
                            setPeriod({
                                since: periodStart(next),
                                value: next,
                            });
                            setPage(0);
                        }}
                    >
                        <SelectTrigger
                            aria-label={__('Filter by period')}
                            className={cn('w-48')}
                        >
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="24h">
                                {__('Last 24 hours')}
                            </SelectItem>
                            <SelectItem value="7d">
                                {__('Last 7 days')}
                            </SelectItem>
                            <SelectItem value="30d">
                                {__('Last 30 days')}
                            </SelectItem>
                            <SelectItem value={ALL}>
                                {__('All time')}
                            </SelectItem>
                        </SelectContent>
                    </Select>
                </div>

                {error && (
                    <Alert variant="destructive">
                        <AlertTitle>{__('Error')}</AlertTitle>
                        <AlertDescription>
                            {__('Failed to load activity.')}
                        </AlertDescription>
                    </Alert>
                )}
                {!loading && !error && items.length === 0 && (
                    <p className={cn('text-muted-foreground', 'text-sm')}>
                        {__('No activity matches the current filters.')}
                    </p>
                )}
                {workspace && id && items.length > 0 && (
                    <ul className={cn('flex', 'flex-col', 'gap-3')}>
                        {items.map((item) => (
                            <ActivityItem
                                item={item}
                                key={item.id}
                                projectId={id}
                                workspaceId={workspace.id}
                            />
                        ))}
                    </ul>
                )}

                {(page > 0 || hasOlder) && (
                    <div className={cn('flex', 'gap-2')}>
                        <Button
                            disabled={loading || page === 0}
                            size="sm"
                            variant="link"
                            onClick={() => setPage(Math.max(0, page - 1))}
                        >
                            {__('More recent')}
                        </Button>
                        <Button
                            disabled={loading || !hasOlder}
                            size="sm"
                            variant="link"
                            onClick={() => setPage(page + 1)}
                        >
                            {__('Older')}
                        </Button>
                    </div>
                )}
            </CardContent>
        </Card>
    );
};

export default ProjectActivities;
