import { useState } from 'react';
import { Link } from 'react-router';

import { useCurrentProject } from '@busypeople/app/pages/workspace/projects/project-context';
import { projectPath } from '@busypeople/app/pages/workspace/projects/project-tab';
import { useProjectSprints } from '@busypeople/app/pages/workspace/projects/sprints/context';
import { useSprintLabels } from '@busypeople/app/pages/workspace/projects/sprints/labels';
import { useIsProjectAdmin } from '@busypeople/app/pages/workspace/projects/use-project-admin';
import { describeError } from '@busypeople/lib/error/describe';
import { isConflictError } from '@busypeople/lib/error/service.error';
import { sprintEnded, sprintProgress } from '@busypeople/lib/time/sprints';
import { DateTime } from '@busypeople/lib/time/types';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '@busypeople/ui/components/alert-dialog';
import { Button } from '@busypeople/ui/components/button';
import {
    Card,
    CardAction,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@busypeople/ui/components/card';
import useAPI from '@busypeople/ui/hooks/api/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

import { IterationCw } from 'lucide-react';

interface IProgressRowProps {
    label: string;
    /** 0 to 1. */
    ratio: number;
}

const ProgressRow = ({ label, ratio }: IProgressRowProps) => (
    <div className={cn('flex', 'flex-col', 'gap-1.5')}>
        <span className={cn('text-muted-foreground', 'text-sm')}>{label}</span>
        <div
            aria-valuemax={100}
            aria-valuemin={0}
            aria-valuenow={Math.round(ratio * 100)}
            className={cn(
                'bg-muted',
                'h-2',
                'overflow-hidden',
                'rounded-full',
                'w-full',
            )}
            role="progressbar"
        >
            <div
                className={cn('bg-primary', 'h-full', 'transition-all')}
                style={{ width: `${Math.min(100, ratio * 100)}%` }}
            />
        </div>
    </div>
);

/**
 * Project home card of the current sprint: its number and dates, how far
 * into it we are, and how many of its tasks are done (completed or
 * archived). The project's admins can close it: its open tasks move to the
 * next sprint, which becomes current.
 */
export const CurrentSprintCard = () => {
    const { __, __n } = useI18N();
    const { projects: projectsApi } = useAPI();
    const { workspace } = useWorkspace();
    const { getLogger } = useLogger();
    const { projectId, slug } = useCurrentProject();
    const canClose = useIsProjectAdmin(projectId);
    const { current, currentNumber, loaded, reload, settings } =
        useProjectSprints();
    const labels = useSprintLabels();

    const [confirming, setConfirming] = useState(false);
    const [closing, setClosing] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const today = DateTime.now();
    const progress =
        current && settings
            ? sprintProgress(current.start_date, settings.lengthDays, today)
            : null;
    const ended = !!current && sprintEnded(current.end_date, today);

    const close = async () => {
        if (!workspace) return;
        setClosing(true);
        setError(null);
        try {
            await projectsApi.projectsIdSprintsCurrentClosePost(
                workspace.id,
                projectId,
            );
            getLogger(
                '@busypeople/app/pages/workspace/projects/sprints/current-card:close',
            ).debug('current sprint closed', {
                projectId,
                sprint: currentNumber,
            });
            setConfirming(false);
        } catch (err) {
            getLogger(
                '@busypeople/app/pages/workspace/projects/sprints/current-card:close',
            ).debug('failed to close current sprint', {
                conflict: isConflictError(err),
                error: describeError(err),
                projectId,
            });
            setError(
                isConflictError(err)
                    ? __(
                          'The sprint was already closed, or sprints were turned off.',
                      )
                    : __('Failed to close the sprint.'),
            );
        } finally {
            setClosing(false);
            // The current sprint changed (or something else did on a
            // conflict): reload the project and its sprints.
            reload({ project: true });
        }
    };

    return (
        <Card>
            <CardHeader>
                <CardDescription>{__('Current sprint')}</CardDescription>
                <CardTitle
                    className={cn('flex', 'gap-2', 'items-center', 'text-3xl')}
                >
                    <IterationCw
                        className={cn('size-6', 'text-muted-foreground')}
                    />
                    {labels.short(currentNumber)}
                </CardTitle>
                {current && (
                    <CardDescription>
                        {labels.dates({
                            endDate: current.end_date,
                            number: current.number,
                            startDate: current.start_date,
                        })}
                    </CardDescription>
                )}
                {canClose && current && (
                    <CardAction>
                        <Button
                            size="sm"
                            variant={ended ? 'default' : 'outline'}
                            onClick={() => {
                                setError(null);
                                setConfirming(true);
                            }}
                        >
                            {__('Close sprint')}
                        </Button>
                    </CardAction>
                )}
            </CardHeader>
            <CardContent className={cn('flex', 'flex-col', 'gap-4')}>
                {!loaded || !current ? (
                    <p className={cn('text-muted-foreground', 'text-sm')}>
                        {loaded ? __('Failed to load the sprint.') : '…'}
                    </p>
                ) : (
                    <>
                        {/* Time and tasks side by side, stacked on small
                            screens. */}
                        <div
                            className={cn(
                                'gap-4',
                                'grid',
                                'grid-cols-1',
                                'md:grid-cols-2',
                            )}
                        >
                            {progress && settings && (
                                <ProgressRow
                                    label={__(
                                        'Day %d of %d',
                                        progress.elapsed,
                                        settings.lengthDays,
                                    )}
                                    ratio={progress.ratio}
                                />
                            )}
                            {current.tasks_count === 0 ? (
                                <p
                                    className={cn(
                                        'text-muted-foreground',
                                        'text-sm',
                                    )}
                                >
                                    {__('No tasks planned')}
                                </p>
                            ) : (
                                <ProgressRow
                                    label={__n(
                                        '%d of %d task done',
                                        '%d of %d tasks done',
                                        current.tasks_count,
                                        current.done_tasks_count,
                                        current.tasks_count,
                                    )}
                                    ratio={
                                        current.done_tasks_count /
                                        current.tasks_count
                                    }
                                />
                            )}
                        </div>
                        {ended && canClose && (
                            <p className={cn('text-sm', 'text-warning')}>
                                {__(
                                    'This sprint has ended. Close it to move on to the next one.',
                                )}
                            </p>
                        )}
                        <Link
                            className={cn(
                                'hover:underline',
                                'text-primary',
                                'text-sm',
                                'w-fit',
                            )}
                            to={`${projectPath(slug, 'tasks')}?sprint=current`}
                        >
                            {__('Show the tasks of this sprint')}
                        </Link>
                    </>
                )}
            </CardContent>

            <AlertDialog open={confirming} onOpenChange={setConfirming}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>
                            {__('Close sprint %d?', currentNumber)}
                        </AlertDialogTitle>
                        <AlertDialogDescription>
                            {__(
                                'Open tasks of this sprint move to sprint %d, which becomes the current sprint. Completed and archived tasks stay in sprint %d.',
                                currentNumber + 1,
                                currentNumber,
                            )}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    {error && (
                        <p className={cn('text-destructive', 'text-sm')}>
                            {error}
                        </p>
                    )}
                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={closing}>
                            {__('Cancel')}
                        </AlertDialogCancel>
                        <AlertDialogAction
                            disabled={closing}
                            onClick={(e) => {
                                e.preventDefault();
                                void close();
                            }}
                        >
                            {closing ? __('Closing…') : __('Close sprint')}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </Card>
    );
};
