import { Link, Navigate } from 'react-router';

import { useProjectMilestones } from '@busypeople/app/pages/workspace/projects/milestones/context';
import { isOverdue } from '@busypeople/app/pages/workspace/projects/milestones/form';
import { useCurrentProject } from '@busypeople/app/pages/workspace/projects/project-context';
import {
    projectPath,
    useProjectHref,
} from '@busypeople/app/pages/workspace/projects/project-tab';
import { useProjectAdmin } from '@busypeople/app/pages/workspace/projects/use-project-admin';
import {
    useProjectBreadcrumb,
    useProjectPage,
} from '@busypeople/app/pages/workspace/projects/use-project-page';
import { DateTime } from '@busypeople/lib/time/types';
import { Badge } from '@busypeople/ui/components/badge';
import { Card, CardContent } from '@busypeople/ui/components/card';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

import { Plus } from 'lucide-react';

/**
 * Milestones of the project (`/projects/:projectSlug/milestones`): open ones
 * first, then by due date, then by name. Each shows its due date (red once
 * overdue), whether it is completed, and links to its page and its tasks.
 */
const MilestonesList = () => {
    const { __, __n, locale } = useI18N();
    const { project, projectId, slug } = useCurrentProject();
    const { enabled, loaded, milestones } = useProjectMilestones();
    const canAdmin = useProjectAdmin(projectId);
    const projectHref = useProjectHref();

    const projectCrumbs = useProjectBreadcrumb();
    useProjectPage({
        actions:
            canAdmin && enabled
                ? [
                      {
                          href: projectPath(slug, 'new/milestone'),
                          icon: Plus,
                          label: __('New milestone'),
                      },
                  ]
                : undefined,
        breadcrumb: projectCrumbs({ label: __('Milestones') }),
        description: __('Steps of the project, each with its tasks.'),
        title: __('Milestones'),
    });

    if (!enabled) {
        return <Navigate replace to={projectHref(project)} />;
    }

    return (
        <div className={cn('flex', 'flex-col', 'gap-3', 'w-full')}>
            {!loaded && <Skeleton className={cn('h-20', 'w-full')} />}
            {loaded && milestones.length === 0 && (
                <p className={cn('text-muted-foreground', 'text-sm')}>
                    {__('No milestone yet.')}
                </p>
            )}
            {milestones.map((m) => (
                <Card key={m.id}>
                    <CardContent
                        className={cn(
                            'flex',
                            'flex-wrap',
                            'gap-x-6',
                            'gap-y-2',
                            'items-center',
                        )}
                    >
                        <div
                            className={cn(
                                'flex',
                                'flex-1',
                                'flex-col',
                                'gap-1',
                                'min-w-48',
                            )}
                        >
                            <Link
                                className={cn('font-medium', 'hover:underline')}
                                to={projectPath(slug, `milestones/${m.id}`)}
                            >
                                {m.name}
                            </Link>
                            <span
                                className={cn(
                                    'text-sm',
                                    isOverdue(m)
                                        ? 'text-destructive'
                                        : 'text-muted-foreground',
                                )}
                            >
                                {m.due_date
                                    ? __(
                                          'Due %s',
                                          DateTime.fromISO(m.due_date)
                                              .setLocale(
                                                  locale?.luxonCode ?? 'en-US',
                                              )
                                              .toLocaleString(
                                                  DateTime.DATE_MED,
                                              ),
                                      )
                                    : __('No due date')}
                            </span>
                        </div>
                        <Badge
                            variant={m.completed_at ? 'secondary' : 'outline'}
                        >
                            {m.completed_at ? __('Completed') : __('Open')}
                        </Badge>
                        <Link
                            className={cn('hover:underline', 'text-sm')}
                            to={`${projectPath(slug, 'tasks')}?milestone=${m.id}`}
                        >
                            {__n(
                                '%d task',
                                '%d tasks',
                                m.tasks_count,
                                m.tasks_count,
                            )}
                        </Link>
                    </CardContent>
                </Card>
            ))}
        </div>
    );
};

export default MilestonesList;
