import { useRef } from 'react';
import { useForm } from 'react-hook-form';

import {
    type TaskFields,
    taskFieldsSchema,
} from '@busypeople/app/pages/workspace/projects/tasks/details-schema';
import type { TaskEdits } from '@busypeople/app/pages/workspace/projects/tasks/use-task-edits';
import { setServiceErrors } from '@busypeople/lib/form/set-service-errors';
import type { ProjectsTaskOutput } from '@busypeople/server/client/api';
import { Form, FormField, FormRootError } from '@busypeople/ui/components/form';
import { Input } from '@busypeople/ui/components/input';
import useAPI from '@busypeople/ui/hooks/api/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

import { zodResolver } from '@hookform/resolvers/zod';

/** The title edit: the task page's name rules. */
const nameFormSchema = taskFieldsSchema.pick({ name: true });
type NameFormValues = Pick<TaskFields, 'name'>;

interface ITaskNameFormProps {
    /** The input's look (the size of the title it replaces). */
    className?: string;
    edits: Pick<TaskEdits, 'run' | 'saveFailed' | 'saving'>;
    /** The edit is over: saved, unchanged or cancelled. */
    onDone: () => void;
    projectId: string;
    task: ProjectsTaskOutput;
    workspaceId: string;
}

/**
 * A task's title being renamed in place: Enter or leaving the field saves
 * it, Escape gives it up.
 */
export function TaskNameForm({
    className,
    edits,
    onDone,
    projectId,
    task,
    workspaceId,
}: ITaskNameFormProps) {
    const { __ } = useI18N();
    const { projects: api } = useAPI();
    const form = useForm<NameFormValues>({
        defaultValues: { name: task.name },
        resolver: zodResolver(nameFormSchema),
    });
    // Escape cancels the edit: the blur that follows must not save.
    const cancelled = useRef(false);

    const save = async (values: NameFormValues) => {
        if (cancelled.current) return;
        const name = values.name.trim();
        if (name === task.name) {
            onDone();
            return;
        }
        const ok = await edits.run(
            'name',
            () =>
                api.projectsIdTasksTaskIdPatch(
                    workspaceId,
                    projectId,
                    task.id,
                    {
                        name,
                    },
                ),
            (err) => {
                const handled = setServiceErrors(form, err, {
                    conflict: {
                        field: 'name',
                        message: __('A task with this name already exists.'),
                    },
                });
                if (!handled) {
                    form.setError('root', { message: edits.saveFailed() });
                }
                return null;
            },
        );
        if (ok) onDone();
    };
    const submit = () => {
        if (cancelled.current) return;
        void form.handleSubmit(save)();
    };

    return (
        <Form
            className={cn('flex', 'flex-col', 'gap-2')}
            form={form}
            onSubmit={save}
        >
            <FormField
                control={form.control}
                label={__('Name')}
                labelClassName={cn('sr-only')}
                name="name"
                required
            >
                {({ field, id, invalid, required }) => (
                    <Input
                        {...field}
                        aria-invalid={invalid}
                        autoFocus
                        className={className}
                        disabled={edits.saving}
                        id={id}
                        maxCharacters={256}
                        required={required}
                        onBlur={() => {
                            field.onBlur();
                            submit();
                        }}
                        onKeyDown={(e) => {
                            if (e.key === 'Escape') {
                                // Not closing the panel it is in.
                                e.stopPropagation();
                                cancelled.current = true;
                                onDone();
                            }
                        }}
                    />
                )}
            </FormField>
            <FormRootError />
        </Form>
    );
}
