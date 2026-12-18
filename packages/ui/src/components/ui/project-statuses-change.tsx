import * as React from 'react';

import type {
    ProjectsMoveOutputStatuses,
    ProjectsSwitchStatusesOutput,
} from '@busypeople/server/client/api';
import {
    AlertDialog,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '@busypeople/ui/components/alert-dialog';
import { Button } from '@busypeople/ui/components/button';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

/**
 * What a move or a switch does to a project's task statuses: kept as a
 * copy of its group's, or replaced by its new group's (the statuses
 * removed, the tasks back to Todo, the boards showing every status).
 */
function ProjectStatusesChange({
    change,
}: {
    change: ProjectsMoveOutputStatuses;
}) {
    const { __, __n } = useI18N();
    return (
        <section
            className={cn('flex', 'flex-col', 'gap-1')}
            data-slot="project-statuses-change"
        >
            <h3 className={cn('font-medium', 'text-foreground', 'text-sm')}>
                {__('Statuses')}
            </h3>
            {change.kind === 'copied' ? (
                <p>
                    {__(
                        'The project keeps a copy of the group’s statuses as its own. No task changes status.',
                    )}
                </p>
            ) : (
                <>
                    <p>
                        {change.removed.length
                            ? __(
                                  'The project’s statuses are replaced by the group’s:',
                              )
                            : __('The project uses the group’s statuses.')}
                    </p>
                    {change.removed.length > 0 && (
                        <p className={cn('text-foreground')}>
                            {__('Removed: %s', change.removed.join(', '))}
                        </p>
                    )}
                    <p>
                        {change.tasks_reset
                            ? __n(
                                  '%d task goes back to Todo.',
                                  '%d tasks go back to Todo.',
                                  change.tasks_reset,
                                  change.tasks_reset,
                              )
                            : __('No task changes status.')}
                    </p>
                    {change.boards_reset.length > 0 && (
                        <p>
                            {__n(
                                'This board shows every status again: %2$s',
                                'These boards show every status again: %2$s',
                                change.boards_reset.length,
                                change.boards_reset.length,
                                change.boards_reset
                                    .map((board) => board.name)
                                    .join(', '),
                            )}
                        </p>
                    )}
                </>
            )}
        </section>
    );
}

/**
 * Confirms switching a project to its group's statuses (`inherit`), or to
 * its own: it first previews the switch (the server's dry run), then says
 * what it does to the statuses. Stays open while switching; a failure is
 * said here.
 */
function ProjectStatusesSwitchDialog({
    group,
    inherit,
    loadPreview,
    onConfirm,
    onOpenChange,
}: {
    /** The project's group, by name. */
    group: string;
    /** The switch; null: closed. True: to the group's statuses. */
    inherit: boolean | null;
    /** The dry run of this switch, called on opening. */
    loadPreview: () => Promise<ProjectsSwitchStatusesOutput>;
    onConfirm: () => Promise<void>;
    onOpenChange: (open: boolean) => void;
}) {
    const { __ } = useI18N();
    const [preview, setPreview] = React.useState<
        'failed' | 'loading' | ProjectsSwitchStatusesOutput
    >('loading');
    const [busy, setBusy] = React.useState(false);
    const [failed, setFailed] = React.useState(false);

    const loadRef = React.useRef(loadPreview);
    loadRef.current = loadPreview;
    const open = inherit !== null;
    React.useEffect(() => {
        if (!open) return;
        let cancelled = false;
        setPreview('loading');
        setFailed(false);
        loadRef
            .current()
            .then((res) => {
                if (!cancelled) setPreview(res);
            })
            .catch(() => {
                if (!cancelled) setPreview('failed');
            });
        return () => {
            cancelled = true;
        };
    }, [open, /* effect dep */ inherit]);

    const confirm = async () => {
        setBusy(true);
        setFailed(false);
        try {
            await onConfirm();
            onOpenChange(false);
        } catch {
            setFailed(true);
        } finally {
            setBusy(false);
        }
    };

    const ready = typeof preview === 'object' ? preview : null;

    return (
        <AlertDialog
            open={open}
            onOpenChange={(next) => {
                if (busy) return;
                onOpenChange(next);
            }}
        >
            <AlertDialogContent>
                <AlertDialogHeader>
                    <AlertDialogTitle>
                        {inherit
                            ? __('Use the statuses of “%s”?', group)
                            : __('Use the project’s own statuses?')}
                    </AlertDialogTitle>
                    <AlertDialogDescription>
                        {inherit
                            ? __(
                                  'The project’s statuses are then those of its group, changed in the group only.',
                              )
                            : __(
                                  'The project’s statuses are then its own, changed in its settings; the group’s changes no longer reach it.',
                              )}
                    </AlertDialogDescription>
                </AlertDialogHeader>
                <div
                    className={cn(
                        'flex',
                        'flex-col',
                        'gap-3',
                        'max-h-[50vh]',
                        'overflow-y-auto',
                        'text-muted-foreground',
                        'text-sm',
                    )}
                    data-slot="project-statuses-switch-preview"
                >
                    {preview === 'loading' && (
                        <p>{__('Checking what the change does…')}</p>
                    )}
                    {preview === 'failed' && (
                        <p className={cn('text-destructive')} role="alert">
                            {__(
                                'What the change does could not be checked. Try again.',
                            )}
                        </p>
                    )}
                    {ready &&
                        (ready.statuses ? (
                            <ProjectStatusesChange change={ready.statuses} />
                        ) : (
                            <p>{__('Nothing changes.')}</p>
                        ))}
                </div>
                {failed && (
                    <p
                        className={cn('text-destructive', 'text-sm')}
                        role="alert"
                    >
                        {__('The statuses could not be changed. Try again.')}
                    </p>
                )}
                <AlertDialogFooter>
                    <AlertDialogCancel disabled={busy}>
                        {__('Cancel')}
                    </AlertDialogCancel>
                    <Button
                        disabled={busy || !ready}
                        type="button"
                        onClick={() => void confirm()}
                    >
                        {inherit
                            ? __('Use the group’s statuses')
                            : __('Use the project’s own statuses')}
                    </Button>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    );
}

export { ProjectStatusesChange, ProjectStatusesSwitchDialog };
