import { useState } from 'react';

import { describeError } from '@busypeople/lib/error/describe';
import {
    AlertDialog,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '@busypeople/ui/components/alert-dialog';
import { Button } from '@busypeople/ui/components/button';
import useAPI from '@busypeople/ui/hooks/api/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

interface ITodoRemoveTaskDialogProps {
    /** The task's number, said in the question. */
    number: number;
    onOpenChange: (open: boolean) => void;
    /**
     * The link is gone (unlinked, or its task deleted): the to-do stays,
     * a plain to-do.
     */
    onUnlinked: () => void;
    open: boolean;
    /** The task's project, to delete it in. */
    project: string;
    /** It's a subtask (the to-do is in its parent's description). */
    subTask: boolean;
    /** The linked task's id. */
    task: string;
}

/**
 * Asks, for a linked to-do: delete its (sub)task, or only unlink it.
 * Either way the to-do stays, as a plain to-do.
 */
export function TodoRemoveTaskDialog({
    number,
    onOpenChange,
    onUnlinked,
    open,
    project,
    subTask,
    task,
}: ITodoRemoveTaskDialogProps) {
    const { __ } = useI18N();
    const { projects: api } = useAPI();
    const { workspace } = useWorkspace();
    const { getLogger } = useLogger();
    const [deleting, setDeleting] = useState(false);
    const [failed, setFailed] = useState(false);

    const remove = async () => {
        setDeleting(true);
        setFailed(false);
        try {
            await api.projectsIdTasksTaskIdDelete(
                workspace?.id ?? '',
                project,
                task,
            );
            onUnlinked();
            onOpenChange(false);
        } catch (err) {
            getLogger(
                '@busypeople/ui/components/ui/rich-text-editor-todo-remove-dialog',
            ).debug('failed to delete a to-do task', {
                error: describeError(err),
                project,
                task,
            });
            setFailed(true);
        } finally {
            setDeleting(false);
        }
    };

    return (
        <AlertDialog open={open} onOpenChange={onOpenChange}>
            <AlertDialogContent
                className={cn('sm:max-w-md')}
                data-slot="rich-text-editor-todo-remove-dialog"
            >
                <AlertDialogHeader>
                    <AlertDialogTitle>
                        {subTask
                            ? __('Delete subtask #%d?', number)
                            : __('Delete task #%d?', number)}
                    </AlertDialogTitle>
                    <AlertDialogDescription>
                        {__(
                            'Its comments and history go with it. The to-do stays here, as a plain to-do.',
                        )}
                    </AlertDialogDescription>
                </AlertDialogHeader>
                {failed && (
                    <p className={cn('text-destructive', 'text-sm')}>
                        {subTask
                            ? __('The subtask could not be deleted.')
                            : __('The task could not be deleted.')}
                    </p>
                )}
                <AlertDialogFooter>
                    <Button
                        disabled={deleting}
                        variant="outline"
                        onClick={() => {
                            onUnlinked();
                            onOpenChange(false);
                        }}
                    >
                        {__('Unlink only')}
                    </Button>
                    <Button
                        disabled={deleting}
                        variant="destructive"
                        onClick={() => void remove()}
                    >
                        {subTask ? __('Delete subtask') : __('Delete task')}
                    </Button>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    );
}
