import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Navigate, useNavigate } from 'react-router';

import { useProjectMilestones } from '@busypeople/app/pages/workspace/projects/milestones/context';
import {
    milestoneCreateFormSchema,
    milestoneCreateFormValues,
    toMilestonePostInput,
} from '@busypeople/app/pages/workspace/projects/milestones/create-schema';
import type { MilestoneCreateFormValues } from '@busypeople/app/pages/workspace/projects/milestones/create-schema';
import { MILESTONE_NAME_MAX_LENGTH } from '@busypeople/app/pages/workspace/projects/milestones/form';
import { hasContent } from '@busypeople/app/pages/workspace/projects/milestones/rich-text';
import { useCurrentProject } from '@busypeople/app/pages/workspace/projects/project-context';
import {
    projectPath,
    useProjectHref,
} from '@busypeople/app/pages/workspace/projects/project-tab';
import {
    useProjectBreadcrumb,
    useProjectPage,
} from '@busypeople/app/pages/workspace/projects/use-project-page';
import { describeError } from '@busypeople/lib/error/describe';
import { isConflictError } from '@busypeople/lib/error/service.error';
import { setServiceErrors } from '@busypeople/lib/form/set-service-errors';
import { Card, CardContent } from '@busypeople/ui/components/card';
import { FieldGroup } from '@busypeople/ui/components/field';
import {
    Form,
    FormDatePicker,
    FormField,
    FormRootError,
    FormSubmit,
} from '@busypeople/ui/components/form';
import { Input } from '@busypeople/ui/components/input';
import { RichTextEditor } from '@busypeople/ui/components/rich-text-editor';
import useAPI from '@busypeople/ui/hooks/api/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import useWorkspaceState from '@busypeople/ui/hooks/workspace/use-state';
import { cn } from '@busypeople/ui/lib/utils';

import { zodResolver } from '@hookform/resolvers/zod';
import { Save } from 'lucide-react';

/**
 * New milestone page (`/projects/:projectSlug/new/milestone`), for
 * admins: name, optional due date and description. The description is
 * saved first as an internal document of the project.
 */
const CreateMilestone = () => {
    const { __ } = useI18N();
    const navigate = useNavigate();
    const { project, projectId, slug } = useCurrentProject();
    const { enabled, reload } = useProjectMilestones();
    const { projects: projectsApi } = useAPI();
    const { workspace } = useWorkspace();
    const { getLogger } = useLogger();
    const { readOnly } = useWorkspaceState();
    const projectHref = useProjectHref();

    // Not a form value: the description editor is still uploading a file.
    const [uploading, setUploading] = useState(false);

    const form = useForm<MilestoneCreateFormValues>({
        defaultValues: milestoneCreateFormValues(),
        resolver: zodResolver(milestoneCreateFormSchema),
    });

    const projectCrumbs = useProjectBreadcrumb();
    useProjectPage({
        breadcrumb: projectCrumbs(
            { href: projectPath(slug, 'milestones'), label: __('Milestones') },
            { label: __('New milestone') },
        ),
        description: __('Create a milestone in this project.'),
        title: __('New milestone'),
    });

    // Off, or nothing is created in a read-only workspace.
    if (!enabled || readOnly) {
        return <Navigate replace to={projectHref(project)} />;
    }

    const onSubmit = async (values: MilestoneCreateFormValues) => {
        const logger = getLogger(
            '@busypeople/app/pages/workspace/projects/milestones/create:onSubmit',
        );
        if (!workspace) {
            form.setError('root', { message: __('No workspace selected.') });
            return;
        }
        let milestoneId: string;
        try {
            // The description goes with it: the server creates its document.
            const res = await projectsApi.projectsIdMilestonesPost(
                workspace.id,
                projectId,
                {
                    ...toMilestonePostInput(values),
                    ...(values.description && hasContent(values.description)
                        ? { description: values.description }
                        : {}),
                },
            );
            milestoneId = res.data.id;
            logger.debug('milestone created', { milestoneId, projectId });
        } catch (err) {
            logger.debug('failed to create milestone', {
                conflict: isConflictError(err),
                error: describeError(err),
                projectId,
            });
            const handled = setServiceErrors(form, err, {
                conflict: {
                    field: 'name',
                    message: __('A milestone with this name already exists.'),
                },
                fields: { due_date: 'dueDate' },
            });
            if (!handled) {
                form.setError('root', {
                    message: __('Failed to create milestone.'),
                });
            }
            return;
        }
        reload();
        navigate(projectPath(slug, `milestones/${milestoneId}`), {
            replace: true,
        });
    };

    return (
        <Form
            className={cn('flex', 'flex-col', 'gap-6', 'w-full')}
            form={form}
            onSubmit={onSubmit}
        >
            <Card>
                <CardContent>
                    <FieldGroup>
                        <FormField
                            control={form.control}
                            label={__('Name')}
                            name="name"
                            required
                        >
                            {({ field, id, invalid, required }) => (
                                <Input
                                    {...field}
                                    aria-invalid={invalid}
                                    className={cn('max-w-sm')}
                                    id={id}
                                    maxLength={MILESTONE_NAME_MAX_LENGTH}
                                    required={required}
                                />
                            )}
                        </FormField>

                        <FormDatePicker
                            clearLabel={__('Clear due date')}
                            control={form.control}
                            controlClassName={cn('max-w-sm')}
                            description={__(
                                'Optional deadline for the milestone.',
                            )}
                            label={__('Due date')}
                            name="dueDate"
                        />

                        <FormField
                            control={form.control}
                            description={__(
                                'Optional details about the milestone.',
                            )}
                            label={__('Description')}
                            name="description"
                        >
                            {({ field }) => (
                                <RichTextEditor
                                    placeholder={__('Add some details…')}
                                    profile="milestone_description"
                                    value={field.value}
                                    onChange={field.onChange}
                                    onUploadingChange={setUploading}
                                />
                            )}
                        </FormField>
                    </FieldGroup>
                </CardContent>
            </Card>

            <FormRootError />

            <div>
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

export default CreateMilestone;
