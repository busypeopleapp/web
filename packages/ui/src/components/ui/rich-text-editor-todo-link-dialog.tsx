import { useEffect } from 'react';
import { useForm } from 'react-hook-form';

import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@busypeople/ui/components/dialog';
import {
    Form,
    FormField,
    FormRootError,
    FormSubmit,
} from '@busypeople/ui/components/form';
import { TaskPicker } from '@busypeople/ui/components/task-picker';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import {
    type TodoLinkValues,
    todoLinkSchema,
} from '@busypeople/ui/lib/rich-text-task';
import { cn } from '@busypeople/ui/lib/utils';

import { zodResolver } from '@hookform/resolvers/zod';

interface ITodoLinkTaskDialogProps {
    /** A task not offered: the one whose description this is. */
    exclude?: string;
    /** The task picked: the to-do is linked to it. */
    onLinked: (taskId: string) => void;
    onOpenChange: (open: boolean) => void;
    open: boolean;
}

/**
 * Links a to-do to a task that exists, picked by its number or name: the
 * to-do then follows it, ticked when it is done.
 */
export function TodoLinkTaskDialog({
    exclude,
    onLinked,
    onOpenChange,
    open,
}: ITodoLinkTaskDialogProps) {
    const { __, __p } = useI18N();
    const form = useForm<TodoLinkValues>({
        defaultValues: { task: '' },
        resolver: zodResolver(todoLinkSchema),
    });

    // Each opening starts afresh.
    useEffect(() => {
        if (open) form.reset({ task: '' });
    }, [form, open]);

    const save = (values: TodoLinkValues) => {
        onLinked(values.task);
        onOpenChange(false);
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent
                className={cn('sm:max-w-md')}
                data-slot="rich-text-editor-todo-link-dialog"
            >
                <DialogHeader>
                    <DialogTitle>{__('Link to a task')}</DialogTitle>
                    <DialogDescription>
                        {__(
                            'The to-do then follows the task: it is ticked when the task is done.',
                        )}
                    </DialogDescription>
                </DialogHeader>
                <Form
                    className={cn('flex', 'flex-col', 'gap-4')}
                    form={form}
                    onSubmit={save}
                >
                    <FormRootError />
                    <FormField
                        control={form.control}
                        label={__('Task')}
                        name="task"
                        required
                    >
                        {({ field, id, invalid }) => (
                            <TaskPicker
                                exclude={exclude}
                                id={id}
                                invalid={invalid}
                                value={field.value || null}
                                onChange={(taskId) =>
                                    field.onChange(taskId ?? '')
                                }
                            />
                        )}
                    </FormField>
                    <DialogFooter>
                        <FormSubmit>{__p('todo-link', 'Link')}</FormSubmit>
                    </DialogFooter>
                </Form>
            </DialogContent>
        </Dialog>
    );
}
