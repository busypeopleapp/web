import * as React from 'react';
import { useForm } from 'react-hook-form';

import {
    decisionTaskDescription,
    decisionTaskName,
} from '@busypeople/lib/documents/decision-task';
import { describeError } from '@busypeople/lib/error/describe';
import { setServiceErrors } from '@busypeople/lib/form/set-service-errors';
import { projectsByName } from '@busypeople/lib/projects/groups';
import {
    Form,
    FormField,
    FormInput,
    FormRootError,
    FormSubmit,
} from '@busypeople/ui/components/form';
import { ProjectPicker } from '@busypeople/ui/components/project-picker';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQuery from '@busypeople/ui/hooks/api/use-query';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import {
    todoTaskSchema,
    type TodoTaskValues,
} from '@busypeople/ui/lib/rich-text-task';
import { cn } from '@busypeople/ui/lib/utils';

import { zodResolver } from '@hookform/resolvers/zod';

const LOGGER = '@busypeople/ui/components/page-decision-task';

/** A page, as the tasks made from its decisions name it. */
export interface IDecidedPage {
    id: string;
    name: string;
    /** The project it's linked to, if any: the tasks' by default. */
    project: null | string;
}

interface IPageDecisionTaskProps {
    note: null | string;
    /** The task made: its id. */
    onCreated: (taskId: string) => void;
    page: IDecidedPage;
    /** Who asked for the changes; null: not known (a former member). */
    who: null | string;
    workspaceId: string;
}

/**
 * Makes a task of the changes asked for on a page: named from the note, in
 * one of the user's projects, with the page and the whole note in its
 * description.
 */
function PageDecisionTask({
    note,
    onCreated,
    page,
    who,
    workspaceId,
}: IPageDecisionTaskProps) {
    const { __, locale } = useI18N();
    const { projects: api } = useAPI();
    const { getLogger } = useLogger();
    const form = useForm<TodoTaskValues>({
        defaultValues: {
            name: decisionTaskName(note) || __('Changes to %s', page.name),
            project: '',
        },
        resolver: zodResolver(todoTaskSchema),
    });
    const { data } = useAPIQuery(
        () => api.projectsMyGet(workspaceId),
        [api, workspaceId],
        LOGGER,
    );
    const projects = projectsByName(
        (data?.list ?? []).filter((p) => !p.archived_at),
        locale.luxonCode,
    );

    // The page's project, when it's one of theirs, unless they picked one.
    const { getValues, setValue } = form;
    const byDefault =
        page.project &&
        data?.list.some((p) => p.id === page.project && !p.archived_at)
            ? page.project
            : null;
    React.useEffect(() => {
        if (byDefault && !getValues('project')) setValue('project', byDefault);
    }, [byDefault, getValues, setValue]);

    const create = async ({ name, project }: TodoTaskValues) => {
        try {
            const { data: task } = await api.projectsIdTasksPost(
                workspaceId,
                project,
                {
                    description: decisionTaskDescription({
                        document: page.id,
                        intro: who
                            ? __('%s asked for changes to this page:', who)
                            : __('Changes were asked for on this page:'),
                        note,
                    }),
                    name: name.trim(),
                },
            );
            onCreated(task.id);
        } catch (err) {
            getLogger(LOGGER).debug('task not created from a decision', {
                documentId: page.id,
                ...describeError(err),
            });
            if (!setServiceErrors(form, err)) {
                form.setError('root', {
                    message: __('The task could not be created.'),
                });
            }
        }
    };

    return (
        <Form
            className={cn('border-t', 'flex', 'flex-col', 'gap-4', 'pt-4')}
            data-slot="page-decision-task"
            form={form}
            onSubmit={create}
        >
            <FormRootError />
            <FormInput
                autoComplete="off"
                control={form.control}
                label={__('Task')}
                name="name"
                required
            />
            <FormField
                control={form.control}
                description={__(
                    'The message and a link to the page go in the task’s description.',
                )}
                label={__('Project')}
                name="project"
                required
            >
                {({ field, id, invalid }) => (
                    <ProjectPicker
                        id={id}
                        invalid={invalid}
                        projects={projects}
                        ref={field.ref}
                        value={field.value}
                        onValueChange={field.onChange}
                    />
                )}
            </FormField>
            <div className={cn('flex', 'justify-end')}>
                <FormSubmit>{__('Create the task')}</FormSubmit>
            </div>
        </Form>
    );
}

export { PageDecisionTask };
