import { useEffect, useState } from 'react';
import { useForm, useFormState, useWatch } from 'react-hook-form';
import { Navigate, useNavigate } from 'react-router';

import { useCompactPage } from '@busypeople/app/layouts/use-compact-page';
import {
    groupPath,
    useCurrentGroup,
} from '@busypeople/app/pages/workspace/project-groups/group-context';
import {
    type GroupSettingsFormValues,
    groupSettingsFormValues,
    groupSettingsSchema,
    toGroupPatchInput,
} from '@busypeople/app/pages/workspace/project-groups/schema';
import { useGroupBreadcrumb } from '@busypeople/app/pages/workspace/project-groups/use-group-breadcrumb';
import { describeError } from '@busypeople/lib/error/describe';
import { getServiceError } from '@busypeople/lib/error/service.error';
import { setServiceErrors } from '@busypeople/lib/form/set-service-errors';
import {
    Alert,
    AlertDescription,
    AlertTitle,
} from '@busypeople/ui/components/alert';
import { Button } from '@busypeople/ui/components/button';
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
import { cn } from '@busypeople/ui/lib/utils';

import { zodResolver } from '@hookform/resolvers/zod';
import { Save, Trash2 } from 'lucide-react';

/**
 * A project group's settings, for its managers (group or workspace
 * admins): name, slug, description, icon and privacy, and deleting it.
 */
const GroupAdmin = () => {
    const { __ } = useI18N();
    const navigate = useNavigate();
    const { group, groupId, setGroup, slug } = useCurrentGroup();
    const { projectGroups: groupsApi } = useAPI();
    const { workspace } = useWorkspace();
    const { getLogger } = useLogger();

    const form = useForm<GroupSettingsFormValues>({
        defaultValues: groupSettingsFormValues(group),
        resolver: zodResolver(groupSettingsSchema),
    });
    const { isSubmitting } = useFormState({ control: form.control });
    const values = useWatch({
        control: form.control,
    }) as GroupSettingsFormValues;
    const dirty = Object.keys(toGroupPatchInput(values, group)).length > 0;

    // Refill the form whenever the group is read again or saved.
    useEffect(() => {
        form.reset(groupSettingsFormValues(group));
    }, [group, form]);

    const save = async (submitted: GroupSettingsFormValues) => {
        if (!workspace) return;
        const logger = getLogger(
            '@busypeople/app/pages/workspace/project-groups/admin:save',
        );
        try {
            const res = await groupsApi.projectGroupsIdPatch(
                workspace.id,
                groupId,
                toGroupPatchInput(submitted, group),
            );
            logger.info('project group updated', { groupId });
            // A new slug moves the URL (see group-route.tsx).
            setGroup(res.data);
        } catch (err) {
            logger.debug('failed to update project group', {
                error: describeError(err),
                groupId,
            });
            // A conflict is on the name or, when the API says so, the slug.
            const slugTaken = getServiceError(err)?.fields?.slug !== undefined;
            const handled = setServiceErrors(form, err, {
                conflict: slugTaken
                    ? {
                          field: 'slug',
                          message: __(
                              'A project group with this slug already exists.',
                          ),
                      }
                    : {
                          field: 'name',
                          message: __(
                              'A project group with this name already exists.',
                          ),
                      },
            });
            if (!handled) {
                form.setError('root', {
                    message: __('Failed to save the project group.'),
                });
            }
        }
    };

    const [deleting, setDeleting] = useState(false);
    const [deleteError, setDeleteError] = useState(false);
    const remove = () => {
        if (!workspace) return;
        setDeleting(true);
        setDeleteError(false);
        const logger = getLogger(
            '@busypeople/app/pages/workspace/project-groups/admin:remove',
        );
        groupsApi
            .projectGroupsIdDelete(workspace.id, groupId)
            .then(() => {
                logger.info('project group deleted', { groupId });
                navigate('/project-groups', { replace: true });
            })
            .catch((err: unknown) => {
                logger.debug('failed to delete project group', {
                    error: describeError(err),
                    groupId,
                });
                setDeleteError(true);
                setDeleting(false);
            });
    };

    const groupCrumbs = useGroupBreadcrumb();
    useCompactPage({
        breadcrumb: groupCrumbs({ label: __('Settings') }),
        description: __('Manage the group’s properties.'),
        title: __('Group settings'),
    });

    // Neither a group admin nor a workspace admin: back to the group.
    if (!group.can_manage) {
        return <Navigate replace to={groupPath(slug)} />;
    }

    return (
        <div
            className={cn(
                'flex',
                'flex-1',
                'flex-col',
                'gap-6',
                'min-h-0',
                'w-full',
            )}
        >
            <Card>
                <CardHeader>
                    <CardTitle>{__('Properties')}</CardTitle>
                    <CardDescription>
                        {__('Group name, address, description and icon.')}
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <Form form={form} onSubmit={save}>
                        <FieldGroup>
                            <FormInput
                                control={form.control}
                                controlClassName={cn('max-w-sm')}
                                description={__('Display name of the group.')}
                                label={__('Name')}
                                name="name"
                                required
                            />
                            <FormInput
                                autoComplete="off"
                                control={form.control}
                                controlClassName={cn('max-w-sm')}
                                description={__(
                                    'The part of the group’s address after /project-groups/: lowercase letters, digits and single hyphens. Links with the old address stop working.',
                                )}
                                label={__('Slug')}
                                name="slug"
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
                        <FormRootError />
                        <div className={cn('flex', 'gap-3', 'mt-6')}>
                            <FormSubmit disabled={!dirty}>
                                <Save className={cn('size-4')} />
                                {isSubmitting ? __('Saving...') : __('Save')}
                            </FormSubmit>
                        </div>
                    </Form>
                </CardContent>
            </Card>

            <Card>
                <CardHeader>
                    <CardTitle>{__('Delete the group')}</CardTitle>
                    <CardDescription>
                        {__(
                            'Its projects stay, in no group, and keep a copy of the labels they use and of its statuses if they use them. No task changes status.',
                        )}
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    {deleteError && (
                        <Alert className={cn('mb-4')} variant="destructive">
                            <AlertTitle>{__('Error')}</AlertTitle>
                            <AlertDescription>
                                {__('Failed to delete the project group.')}
                            </AlertDescription>
                        </Alert>
                    )}
                    <Button
                        confirmOnClick={{
                            // @gettext: %s is the group name
                            message: __(
                                'Delete the group %s? Its projects stay, in no group, and keep a copy of the labels they use and of its statuses if they use them. No task changes status.',
                                group.name,
                            ),
                            title: __('Delete the group?'),
                        }}
                        disabled={deleting}
                        variant="destructive"
                        onClick={remove}
                    >
                        <Trash2 className={cn('size-4')} />
                        {__('Delete')}
                    </Button>
                </CardContent>
            </Card>
        </div>
    );
};

export default GroupAdmin;
