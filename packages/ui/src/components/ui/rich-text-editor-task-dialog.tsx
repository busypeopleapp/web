import { useEffect } from 'react';
import { useForm } from 'react-hook-form';

import { setServiceErrors } from '@busypeople/lib/form/set-service-errors';
import { projectsByName } from '@busypeople/lib/projects/groups';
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
    FormInput,
    FormRootError,
    FormSelect,
    FormSubmit,
} from '@busypeople/ui/components/form';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQuery from '@busypeople/ui/hooks/api/use-query';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import {
    todoTaskName,
    todoTaskSchema,
    type TodoTaskValues,
    type ITodoTaskDefaults,
} from '@busypeople/ui/lib/rich-text-task';
import { cn } from '@busypeople/ui/lib/utils';

import { zodResolver } from '@hookform/resolvers/zod';

interface ITodoTaskDialogProps {
    /**
     * Where the task goes: under a parent task (a subtask) or in a
     * milestone, its project then fixed; else the project picked first.
     */
    defaults: ITodoTaskDefaults | null;
    /** The task made: its id, to link the to-do to. */
    onCreated: (taskId: string) => void;
    onOpenChange: (open: boolean) => void;
    open: boolean;
    /** The to-do's text, the task's name to start from. */
    text: string;
}

/**
 * Turns a to-do into a task, named from its text, then linked to it (its
 * checkbox follows the task): a subtask of the task whose description it's
 * in, a task of the milestone whose description it's in, else a task of
 * one of the user's projects.
 */
export function TodoTaskDialog({
    defaults,
    onCreated,
    onOpenChange,
    open,
    text,
}: ITodoTaskDialogProps) {
    const { __, locale } = useI18N();
    const { projects: api } = useAPI();
    const { workspace } = useWorkspace();
    const workspaceId = workspace?.id ?? '';
    const form = useForm<TodoTaskValues>({
        defaultValues: { name: '', project: '' },
        resolver: zodResolver(todoTaskSchema),
    });
    const { reset } = form;
    // Under a task or in a milestone: its project, nothing to pick.
    const fixed = !!defaults && (!!defaults.parent || !!defaults.milestone);
    const defaultProject = defaults?.project ?? null;
    const { data } = useAPIQuery(
        () =>
            open && !fixed
                ? api.projectsMyGet(workspaceId)
                : Promise.resolve({ data: null }),
        [api, fixed, open, workspaceId],
        '@busypeople/ui/components/ui/rich-text-editor-task-dialog',
    );
    const projects = projectsByName(
        (data?.list ?? []).filter((p) => !p.archived_at),
        locale.luxonCode,
    );

    useEffect(() => {
        if (!open) return;
        reset({
            name: todoTaskName(text),
            project:
                defaultProject &&
                (fixed ||
                    !data ||
                    data.list.some((p) => p.id === defaultProject))
                    ? defaultProject
                    : '',
        });
    }, [data, defaultProject, fixed, open, reset, text]);

    const save = async (values: TodoTaskValues) => {
        try {
            const res = await api.projectsIdTasksPost(
                workspaceId,
                values.project,
                {
                    ...(defaults?.milestone
                        ? { milestone: defaults.milestone }
                        : {}),
                    ...(defaults?.parent
                        ? { parent_task: defaults.parent }
                        : {}),
                    name: values.name.trim(),
                },
            );
            onCreated(res.data.id);
            onOpenChange(false);
        } catch (err) {
            if (!setServiceErrors(form, err)) {
                form.setError('root', {
                    message: __('The task could not be created.'),
                });
            }
        }
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent
                className={cn('sm:max-w-md')}
                data-slot="rich-text-editor-task-dialog"
            >
                <DialogHeader>
                    <DialogTitle>
                        {defaults?.parent
                            ? __('Make it a subtask')
                            : __('Make it a task')}
                    </DialogTitle>
                    <DialogDescription>
                        {defaults?.parent
                            ? __(
                                  'A subtask of this task. The to-do is then linked to it: it is ticked when the subtask is done.',
                              )
                            : defaults?.milestone
                              ? __(
                                    'A task of this milestone. The to-do is then linked to it: it is ticked when the task is done.',
                                )
                              : __(
                                    'The to-do is then linked to the task: it is ticked when the task is done.',
                                )}
                    </DialogDescription>
                </DialogHeader>
                <Form
                    className={cn('flex', 'flex-col', 'gap-4')}
                    form={form}
                    onSubmit={save}
                >
                    <FormRootError />
                    <FormInput
                        autoComplete="off"
                        control={form.control}
                        label={__('Task')}
                        name="name"
                        required
                    />
                    {!fixed && (
                        <FormSelect
                            control={form.control}
                            label={__('Project')}
                            name="project"
                            options={projects.map((p) => ({
                                label: p.name,
                                value: p.id,
                            }))}
                            placeholder={__('Pick a project…')}
                            required
                        />
                    )}
                    <DialogFooter>
                        <FormSubmit>{__('Create the task')}</FormSubmit>
                    </DialogFooter>
                </Form>
            </DialogContent>
        </Dialog>
    );
}
