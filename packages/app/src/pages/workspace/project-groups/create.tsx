import { useForm, useFormState } from 'react-hook-form';
import { Navigate, useNavigate } from 'react-router';

import { useCompactPage } from '@busypeople/app/layouts/use-compact-page';
import { groupPath } from '@busypeople/app/pages/workspace/project-groups/group-context';
import {
    type GroupCreateFormValues,
    groupCreateFormValues,
    groupCreateSchema,
    toGroupPostInput,
} from '@busypeople/app/pages/workspace/project-groups/schema';
import { useGroupsBreadcrumb } from '@busypeople/app/pages/workspace/project-groups/use-group-breadcrumb';
import { describeError } from '@busypeople/lib/error/describe';
import { setServiceErrors } from '@busypeople/lib/form/set-service-errors';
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
    FormIconPicker,
    FormInput,
    FormRootError,
    FormSubmit,
    FormSwitch,
    FormTextarea,
} from '@busypeople/ui/components/form';
import useAPI from '@busypeople/ui/hooks/api/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import useWorkspaceState from '@busypeople/ui/hooks/workspace/use-state';
import { cn } from '@busypeople/ui/lib/utils';

import { zodResolver } from '@hookform/resolvers/zod';
import { Save } from 'lucide-react';

/**
 * A new project group, by a workspace admin, who becomes its first admin.
 * The server picks its slug from the name.
 */
const CreateGroup = () => {
    const { __ } = useI18N();
    const navigate = useNavigate();
    const { projectGroups: groupsApi } = useAPI();
    const { workspace } = useWorkspace();
    const { getLogger } = useLogger();
    const { readOnly } = useWorkspaceState();

    const form = useForm<GroupCreateFormValues>({
        defaultValues: groupCreateFormValues(),
        resolver: zodResolver(groupCreateSchema),
    });
    const { isSubmitting } = useFormState({ control: form.control });

    const onSubmit = async (values: GroupCreateFormValues) => {
        if (!workspace) {
            form.setError('root', { message: __('No workspace selected.') });
            return;
        }
        const logger = getLogger(
            '@busypeople/app/pages/workspace/project-groups/create:onSubmit',
        );
        try {
            const res = await groupsApi.projectGroupsPost(
                workspace.id,
                toGroupPostInput(values),
            );
            logger.info('project group created', { id: res.data.id });
            navigate(groupPath(res.data.slug));
        } catch (err) {
            logger.debug('failed to create project group', {
                error: describeError(err),
                workspaceId: workspace.id,
            });
            const handled = setServiceErrors(form, err, {
                conflict: {
                    field: 'name',
                    message: __(
                        'A project group with this name already exists.',
                    ),
                },
            });
            if (!handled) {
                form.setError('root', {
                    message: __('Failed to create the project group.'),
                });
            }
        }
    };

    const groupsCrumbs = useGroupsBreadcrumb();
    useCompactPage({
        breadcrumb: [...groupsCrumbs, { label: __('New project group') }],
        description: __(
            'Gather projects by team, client or theme. You become its first admin.',
        ),
        title: __('New project group'),
    });

    // Nothing is created in a read-only workspace: back to the groups.
    if (readOnly) {
        return <Navigate replace to="/project-groups" />;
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
                        {__('Group name, description and icon.')}
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <FieldGroup>
                        <FormInput
                            control={form.control}
                            controlClassName={cn('max-w-sm')}
                            description={__('Display name of the group.')}
                            label={__('Name')}
                            name="name"
                            required
                        />
                        <FormTextarea
                            control={form.control}
                            controlClassName={cn('max-w-sm')}
                            description={__(
                                'A short description of the group.',
                            )}
                            label={__('Description')}
                            name="description"
                            rows={3}
                        />
                        <FormIconPicker
                            control={form.control}
                            controlClassName={cn('max-w-sm')}
                            description={__(
                                'Pick a Lucide icon for this group. Leave empty for the default.',
                            )}
                            label={__('Icon')}
                            name="lucide_icon"
                        />
                        <FormSwitch
                            control={form.control}
                            description={__(
                                'A private group is only visible to its members and the workspace admins.',
                            )}
                            label={__('Private')}
                            name="private"
                        />
                    </FieldGroup>
                </CardContent>
            </Card>

            <FormRootError />

            <div className={cn('flex', 'gap-3')}>
                <FormSubmit>
                    <Save className={cn('size-4')} />
                    {isSubmitting ? __('Creating...') : __('Create')}
                </FormSubmit>
            </div>
        </Form>
    );
};

export default CreateGroup;
