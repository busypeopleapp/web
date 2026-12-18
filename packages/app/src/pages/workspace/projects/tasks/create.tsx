import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Navigate, useNavigate } from 'react-router';

import { useProjectLabels } from '@busypeople/app/pages/workspace/projects/labels/context';
import { useProjectMilestones } from '@busypeople/app/pages/workspace/projects/milestones/context';
import { MilestoneSelect } from '@busypeople/app/pages/workspace/projects/milestones/select';
import { useCurrentProject } from '@busypeople/app/pages/workspace/projects/project-context';
import {
    projectPath,
    useProjectHref,
} from '@busypeople/app/pages/workspace/projects/project-tab';
import { useProjectSprints } from '@busypeople/app/pages/workspace/projects/sprints/context';
import { defaultTaskSprint } from '@busypeople/app/pages/workspace/projects/sprints/rules';
import { SprintSelect } from '@busypeople/app/pages/workspace/projects/sprints/select';
import {
    taskCreateFormSchema,
    taskCreateFormValues,
    toTaskPostInput,
} from '@busypeople/app/pages/workspace/projects/tasks/create-schema';
import type { TaskCreateFormValues } from '@busypeople/app/pages/workspace/projects/tasks/create-schema';
import {
    useProjectBreadcrumb,
    useProjectPage,
} from '@busypeople/app/pages/workspace/projects/use-project-page';
import { describeError } from '@busypeople/lib/error/describe';
import { isNotFoundError } from '@busypeople/lib/error/service.error';
import { setServiceErrors } from '@busypeople/lib/form/set-service-errors';
import { itemLabelsOf, knownLabelIds } from '@busypeople/lib/labels/items';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@busypeople/ui/components/card';
import { FieldGroup } from '@busypeople/ui/components/field';
import {
    Form,
    FormDatePicker,
    FormField,
    FormRootError,
    FormSubmit,
} from '@busypeople/ui/components/form';
import { Input } from '@busypeople/ui/components/input';
import { LabelFields } from '@busypeople/ui/components/label-fields';
import { RichTextEditor } from '@busypeople/ui/components/rich-text-editor';
import { WorkspaceUserPicker } from '@busypeople/ui/components/workspace-user-picker';
import useAPI from '@busypeople/ui/hooks/api/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import { useMemberDisplayName } from '@busypeople/ui/hooks/members/use-member';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import useWorkspaceState from '@busypeople/ui/hooks/workspace/use-state';
import { cn } from '@busypeople/ui/lib/utils';

import { zodResolver } from '@hookform/resolvers/zod';
import { Save, X } from 'lucide-react';

const CreateTask = () => {
    const navigate = useNavigate();
    const { __, __p } = useI18N();
    const nameOf = useMemberDisplayName();
    const {
        project: currentProject,
        projectId: id,
        slug: projectSlug,
    } = useCurrentProject();
    const { projects: projectsApi } = useAPI();
    const { workspace } = useWorkspace();
    const { getLogger } = useLogger();
    const { readOnly } = useWorkspaceState();

    // Not a form value: the description editor is still uploading a file.
    const [uploading, setUploading] = useState(false);
    const { enabled: milestonesEnabled, milestones } = useProjectMilestones();
    const {
        currentNumber,
        enabled: sprintsEnabled,
        reload: reloadSprints,
    } = useProjectSprints();
    const { categories: labelCategories, reload: reloadLabels } =
        useProjectLabels();

    const form = useForm<TaskCreateFormValues>({
        // New tasks go to the next sprint by default.
        defaultValues: taskCreateFormValues(defaultTaskSprint(currentNumber)),
        resolver: zodResolver(taskCreateFormSchema),
    });

    const onSubmit = async (values: TaskCreateFormValues) => {
        const logger = getLogger(
            '@busypeople/app/pages/workspace/projects/tasks/create:onSubmit',
        );
        if (!workspace || !id) {
            form.setError('root', { message: __('No workspace selected.') });
            return;
        }
        try {
            // Values deleted since they were picked are dropped (once the
            // labels are reloaded).
            const input = toTaskPostInput(
                {
                    ...values,
                    labels: knownLabelIds(values.labels, labelCategories),
                },
                {
                    milestonesEnabled,
                    sprintsEnabled,
                },
            );
            // The description goes with it: the server creates its document.
            const created = await projectsApi.projectsIdTasksPost(
                workspace.id,
                id,
                input,
            );
            logger.debug('task created', {
                projectId: id,
                taskId: created.data.id,
            });
            if (input.sprint !== undefined) reloadSprints();
            navigate(projectPath(projectSlug, `tasks`));
        } catch (err) {
            logger.debug('failed to create task', {
                error: describeError(err),
                projectId: id,
            });
            if (values.labels.length > 0 && isNotFoundError(err)) {
                // A picked value was deleted meanwhile.
                reloadLabels();
                form.setError('labels', {
                    message: __(
                        'A label no longer exists. The labels were reloaded.',
                    ),
                });
                return;
            }
            const handled = setServiceErrors(form, err, {
                conflict: {
                    field: 'name',
                    message: __('A task with this name already exists.'),
                },
            });
            if (!handled) {
                form.setError('root', {
                    message: __('Failed to create task.'),
                });
            }
        }
    };

    const projectHref = useProjectHref();
    const projectCrumbs = useProjectBreadcrumb();
    useProjectPage({
        breadcrumb: projectCrumbs({ label: __('New task') }),
        description: __('Create a new task in this project.'),
        title: __('New task'),
    });

    // Nothing is created in a read-only workspace: back to the project.
    if (readOnly) {
        return <Navigate replace to={projectHref(currentProject)} />;
    }

    return (
        <Form
            className={cn(
                'flex',
                'flex-1',
                'flex-col',
                'gap-6',
                'min-h-0',
                'w-full',
            )}
            form={form}
            onSubmit={onSubmit}
        >
            <Card>
                <CardHeader>
                    <CardTitle>{__('Properties')}</CardTitle>
                    <CardDescription>
                        {__('Task name, description and due date.')}
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <FieldGroup>
                        <FormField
                            control={form.control}
                            description={__('Display name of the task.')}
                            label={__('Name')}
                            name="name"
                            required
                        >
                            {({ field, id: inputId, invalid, required }) => (
                                <Input
                                    {...field}
                                    aria-invalid={invalid}
                                    className={cn('max-w-sm')}
                                    id={inputId}
                                    maxCharacters={256}
                                    required={required}
                                />
                            )}
                        </FormField>

                        <FormField
                            control={form.control}
                            description={__('Optional details about the task.')}
                            label={__('Description')}
                            name="description"
                        >
                            {({ field }) => (
                                <RichTextEditor
                                    placeholder={__('Add some details…')}
                                    profile="task_description"
                                    value={field.value}
                                    onChange={field.onChange}
                                    onUploadingChange={setUploading}
                                />
                            )}
                        </FormField>

                        <FormDatePicker
                            clearLabel={__('Clear due date')}
                            control={form.control}
                            controlClassName={cn('max-w-sm')}
                            description={__('Optional deadline for the task.')}
                            label={__('Due date')}
                            name="dueDate"
                        />

                        {milestonesEnabled && (
                            <FormField
                                control={form.control}
                                description={__(
                                    'Optional milestone this task belongs to.',
                                )}
                                label={__('Milestone')}
                                name="milestone"
                            >
                                {({ field }) => (
                                    <MilestoneSelect
                                        className={cn('max-w-sm')}
                                        milestones={milestones}
                                        value={field.value}
                                        onChange={field.onChange}
                                    />
                                )}
                            </FormField>
                        )}

                        {sprintsEnabled && (
                            <FormField
                                control={form.control}
                                description={__(
                                    'Sprint this task is planned in. New tasks go to the next sprint.',
                                )}
                                label={__('Sprint')}
                                name="sprint"
                            >
                                {({ field }) => (
                                    <SprintSelect
                                        className={cn('max-w-sm')}
                                        value={field.value}
                                        onChange={field.onChange}
                                    />
                                )}
                            </FormField>
                        )}

                        {labelCategories.length > 0 && (
                            <FormField
                                control={form.control}
                                description={__(
                                    'The task’s labels, by category.',
                                )}
                                label={__p('labels', 'Labels')}
                                name="labels"
                            >
                                {({ field }) => (
                                    <LabelFields
                                        canEdit
                                        categories={labelCategories}
                                        className={cn('max-w-sm')}
                                        labels={itemLabelsOf(
                                            field.value,
                                            labelCategories,
                                        )}
                                        onChange={field.onChange}
                                    />
                                )}
                            </FormField>
                        )}
                    </FieldGroup>
                </CardContent>
            </Card>

            <Card>
                <CardHeader>
                    <CardTitle>{__('Assignee')}</CardTitle>
                    <CardDescription>
                        {__('Pick a project member to assign this task to.')}
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <FieldGroup>
                        <FormField
                            control={form.control}
                            description={__(
                                'Optional. Search by name among project members.',
                            )}
                            label={__('Assignee')}
                            name="assignee"
                        >
                            {({ field }) =>
                                field.value ? (
                                    <div
                                        className={cn(
                                            'flex',
                                            'flex-wrap',
                                            'gap-2',
                                        )}
                                    >
                                        <button
                                            aria-label={__(
                                                'Remove %s',
                                                nameOf(field.value),
                                            )}
                                            className={cn(
                                                'bg-muted',
                                                'flex',
                                                'gap-1',
                                                'hover:bg-muted/80',
                                                'items-center',
                                                'pl-2',
                                                'pr-1',
                                                'py-1',
                                                'rounded-full',
                                                'text-sm',
                                            )}
                                            type="button"
                                            onClick={() => field.onChange(null)}
                                        >
                                            <span>{nameOf(field.value)}</span>
                                            <X className={cn('size-3.5')} />
                                        </button>
                                    </div>
                                ) : (
                                    // Enter in the search box picks nobody:
                                    // it must not submit the form.
                                    <div
                                        onKeyDown={(e) => {
                                            if (e.key === 'Enter') {
                                                e.preventDefault();
                                            }
                                        }}
                                    >
                                        <WorkspaceUserPicker
                                            className={cn('max-w-sm')}
                                            kind="person"
                                            project={id}
                                            onPicked={field.onChange}
                                        />
                                    </div>
                                )
                            }
                        </FormField>
                    </FieldGroup>
                </CardContent>
            </Card>

            <FormRootError />

            <div className={cn('flex', 'gap-3')}>
                <FormSubmit disabled={uploading}>
                    <Save className={cn('size-4')} />
                    {form.formState.isSubmitting
                        ? __('Creating...')
                        : __('Create')}
                </FormSubmit>
            </div>
        </Form>
    );
};

export default CreateTask;
