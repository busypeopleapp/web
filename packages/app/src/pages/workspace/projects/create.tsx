import { useEffect } from 'react';
import { Controller, useForm, useFormState, useWatch } from 'react-hook-form';
import { Navigate, useNavigate, useSearchParams } from 'react-router';

import { useCompactPage } from '@busypeople/app/layouts/use-compact-page';
import { useIsWorkspaceAdmin } from '@busypeople/app/layouts/use-workspace-admin';
import { useCreatableGroups } from '@busypeople/app/pages/workspace/project-groups/use-creatable-groups';
import {
    addProjectCreateMember,
    NO_GROUP,
    projectCreateConflicts,
    projectCreateFormValues,
    projectCreateSchema,
    toProjectPostInput,
} from '@busypeople/app/pages/workspace/projects/create-schema';
import type {
    ProjectCreateFormValues,
    ProjectCreateMember,
} from '@busypeople/app/pages/workspace/projects/create-schema';
import { useProjectHref } from '@busypeople/app/pages/workspace/projects/project-tab';
import { sprintSettingsErrors } from '@busypeople/app/pages/workspace/projects/sprints/form';
import { SprintSettingsFields } from '@busypeople/app/pages/workspace/projects/sprints/settings-fields';
import { describeError } from '@busypeople/lib/error/describe';
import {
    isConflictError,
    isForbiddenError,
    isNotFoundError,
    isPlanQuotaError,
} from '@busypeople/lib/error/service.error';
import { setServiceErrors } from '@busypeople/lib/form/set-service-errors';
import {
    Alert,
    AlertDescription,
    AlertTitle,
} from '@busypeople/ui/components/alert';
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
    FormField,
    FormIconPicker,
    FormInput,
    FormRootError,
    FormSelect,
    FormSubmit,
    FormSwitch,
} from '@busypeople/ui/components/form';
import { WorkspaceUserPicker } from '@busypeople/ui/components/workspace-user-picker';
import useAPI from '@busypeople/ui/hooks/api/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import { useMemberDisplayName } from '@busypeople/ui/hooks/members/use-member';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import useWorkspaceState from '@busypeople/ui/hooks/workspace/use-state';
import { cn } from '@busypeople/ui/lib/utils';

import { zodResolver } from '@hookform/resolvers/zod';
import { Home, Save, X } from 'lucide-react';

interface IPickedUsersProps {
    onRemove: (userId: string) => void;
    users: ProjectCreateMember[];
}

/** The picked users, each a chip removing it on click. */
const PickedUsers = ({ onRemove, users }: IPickedUsersProps) => {
    const { __ } = useI18N();
    const nameOf = useMemberDisplayName();
    if (users.length === 0) {
        return null;
    }
    return (
        <ul className={cn('flex', 'flex-wrap', 'gap-2')}>
            {users.map((user) => (
                <li key={user.user_id}>
                    <button
                        aria-label={__('Remove %s', nameOf(user))}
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
                        onClick={() => onRemove(user.user_id)}
                    >
                        <span>{nameOf(user)}</span>
                        <X className={cn('size-3.5')} />
                    </button>
                </li>
            ))}
        </ul>
    );
};

const CreateProject = () => {
    const navigate = useNavigate();
    const projectHref = useProjectHref();
    const { __ } = useI18N();
    const nameOf = useMemberDisplayName();
    const { projects: projectsApi } = useAPI();
    const { workspace } = useWorkspace();
    const { getLogger } = useLogger();
    const { readOnly } = useWorkspaceState();
    // Workspace admins create anywhere; the others only in a group they
    // administer (as the server checks it: admins by membership).
    const workspaceAdmin = useIsWorkspaceAdmin({ instanceAdmins: false });
    const creatable = useCreatableGroups();
    // "New project in this group": the group preselected.
    const [params] = useSearchParams();

    const form = useForm<ProjectCreateFormValues>({
        defaultValues: projectCreateFormValues(params.get('group') ?? NO_GROUP),
        resolver: zodResolver(projectCreateSchema),
    });
    // Not a workspace admin: a project goes in a group, the first one by
    // default.
    const firstGroup = creatable.groups[0]?.id;
    useEffect(() => {
        if (workspaceAdmin || !firstGroup) return;
        if (form.getValues('group') === NO_GROUP) {
            form.setValue('group', firstGroup);
        }
    }, [firstGroup, form, workspaceAdmin]);
    const groupOptions = [
        ...(workspaceAdmin ? [{ label: __('No group'), value: NO_GROUP }] : []),
        ...creatable.groups.map((g) => ({ label: g.name, value: g.id })),
    ];
    const { isSubmitted, isSubmitting } = useFormState({
        control: form.control,
    });
    const [admins, group, members, sprints] = useWatch({
        control: form.control,
        name: ['admins', 'group', 'members', 'sprints'],
    });
    // Already admin or member: not offered again by either picker.
    const picked = [...admins, ...members].map((m) => m.user_id);
    const conflicts = projectCreateConflicts({ admins, members });
    const sprintErrors = sprintSettingsErrors(sprints);

    const onSubmit = async (values: ProjectCreateFormValues) => {
        // A user both admin and member: the page shows the alert, and the
        // submit button is disabled (this covers Enter).
        if (projectCreateConflicts(values).length > 0) {
            return;
        }
        if (!workspace) {
            form.setError('root', { message: __('No workspace selected.') });
            return;
        }
        const logger = getLogger(
            '@busypeople/app/pages/workspace/projects/create:onSubmit',
        );
        try {
            const res = await projectsApi.projectsPost(
                workspace.id,
                toProjectPostInput(values),
            );
            logger.info('project created', { id: res.data.id });
            // On to the new project.
            navigate(projectHref(res.data));
        } catch (err) {
            logger.debug('failed to create project', {
                conflict: isConflictError(err),
                error: describeError(err),
                workspaceId: workspace.id,
            });
            if (isPlanQuotaError(err)) {
                form.setError('root', {
                    message: __(
                        'Your plan’s project limit is reached. Ask your instance administrators to change your plan.',
                    ),
                    type: 'plan',
                });
                return;
            }
            if (isNotFoundError(err)) {
                form.setError('group', {
                    message: __('This project group no longer exists.'),
                });
                return;
            }
            if (isForbiddenError(err)) {
                form.setError('root', {
                    message:
                        values.group === NO_GROUP
                            ? __(
                                  'Only workspace admins can create a project outside a group.',
                              )
                            : __(
                                  'Only the group’s admins and workspace admins can create a project in it.',
                              ),
                });
                return;
            }
            const handled = setServiceErrors(form, err, {
                conflict: {
                    field: 'name',
                    message: __('A project with this name already exists.'),
                },
            });
            if (!handled) {
                form.setError('root', {
                    message: __('Failed to create project.'),
                });
            }
        }
    };

    useCompactPage({
        breadcrumb: [
            { href: '/', icon: Home, label: __('Home') },
            { label: __('New project') },
        ],
        description: __('Create a new project in this workspace.'),
        title: __('New project'),
    });

    // Nothing is created in a read-only workspace: back to the projects.
    if (readOnly) {
        return <Navigate replace to="/projects" />;
    }
    // Not a workspace admin, and admin of no group: nowhere to create one.
    if (!workspaceAdmin && creatable.loaded && creatable.groups.length === 0) {
        return <Navigate replace to="/projects" />;
    }
    if (!workspaceAdmin && !creatable.loaded) {
        return creatable.failed ? (
            <Alert variant="destructive">
                <AlertTitle>{__('Error')}</AlertTitle>
                <AlertDescription>
                    {__('Failed to load project groups.')}
                </AlertDescription>
            </Alert>
        ) : null;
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
                        {__('Project name and icon.')}
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <FieldGroup>
                        <FormInput
                            control={form.control}
                            controlClassName={cn('max-w-sm')}
                            description={__('Display name of the project.')}
                            label={__('Name')}
                            name="name"
                            required
                        />

                        {group === NO_GROUP && creatable.groups.length > 0 ? (
                            <Alert variant="warning">
                                <AlertTitle>
                                    {__('This project will be in no group')}
                                </AlertTitle>
                                <AlertDescription>
                                    {__(
                                        'It will have only the members, admins and label categories you give it. To create it in a group, pick one below.',
                                    )}
                                </AlertDescription>
                            </Alert>
                        ) : null}

                        {groupOptions.length > 1 || !workspaceAdmin ? (
                            <FormSelect
                                control={form.control}
                                controlClassName={cn('max-w-sm')}
                                description={__(
                                    'In a group, the project starts with the group’s members, admins and label categories.',
                                )}
                                label={__('Project group')}
                                name="group"
                                options={groupOptions}
                            />
                        ) : null}

                        <FormIconPicker
                            control={form.control}
                            controlClassName={cn('max-w-sm')}
                            description={__(
                                'Pick a Lucide icon for this project. Leave empty for the default.',
                            )}
                            label={__('Icon')}
                            name="lucide_icon"
                        />

                        <FormSwitch
                            control={form.control}
                            description={__(
                                'A private project is only visible to its members.',
                            )}
                            label={__('Private')}
                            name="private"
                        />

                        <FormSwitch
                            control={form.control}
                            description={__(
                                'Group tasks into milestones. Turning this off hides milestones without deleting them.',
                            )}
                            label={__('Milestones')}
                            name="milestones_enabled"
                        />

                        <Controller
                            control={form.control}
                            name="sprints"
                            render={({ field }) => (
                                <SprintSettingsFields
                                    errors={sprintErrors}
                                    showMissing={isSubmitted}
                                    values={field.value}
                                    onChange={field.onChange}
                                />
                            )}
                        />
                    </FieldGroup>
                </CardContent>
            </Card>

            <Card>
                <CardHeader>
                    <CardTitle>{__('Team')}</CardTitle>
                    <CardDescription>
                        {__(
                            'Pick workspace members to add as project admins or members.',
                        )}
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <FieldGroup>
                        <FormField
                            control={form.control}
                            description={__(
                                'Admins can manage project settings and members.',
                            )}
                            label={__('Admins')}
                            name="admins"
                        >
                            {({ field, id }) => (
                                <>
                                    <WorkspaceUserPicker
                                        className={cn('max-w-sm')}
                                        exclude={picked}
                                        id={id}
                                        kind="person"
                                        onPicked={(user) =>
                                            field.onChange(
                                                addProjectCreateMember(
                                                    field.value,
                                                    user,
                                                ),
                                            )
                                        }
                                    />
                                    <PickedUsers
                                        users={field.value}
                                        onRemove={(userId) =>
                                            field.onChange(
                                                field.value.filter(
                                                    (u) => u.user_id !== userId,
                                                ),
                                            )
                                        }
                                    />
                                </>
                            )}
                        </FormField>

                        <FormField
                            control={form.control}
                            description={__(
                                'Members can access project content and contribute.',
                            )}
                            label={__('Members')}
                            name="members"
                        >
                            {({ field, id }) => (
                                <>
                                    <WorkspaceUserPicker
                                        className={cn('max-w-sm')}
                                        exclude={picked}
                                        id={id}
                                        onPicked={(user) =>
                                            field.onChange(
                                                addProjectCreateMember(
                                                    field.value,
                                                    user,
                                                ),
                                            )
                                        }
                                    />
                                    <PickedUsers
                                        users={field.value}
                                        onRemove={(userId) =>
                                            field.onChange(
                                                field.value.filter(
                                                    (u) => u.user_id !== userId,
                                                ),
                                            )
                                        }
                                    />
                                </>
                            )}
                        </FormField>
                    </FieldGroup>
                    {conflicts.length > 0 && (
                        <Alert className={cn('mt-4')} variant="destructive">
                            <AlertTitle>
                                {__(
                                    'A user cannot be both an admin and a member.',
                                )}
                            </AlertTitle>
                            <AlertDescription>
                                {__(
                                    'Remove from one of the lists: %s',
                                    conflicts.map((m) => nameOf(m)).join(', '),
                                )}
                            </AlertDescription>
                        </Alert>
                    )}
                </CardContent>
            </Card>

            <FormRootError />

            <div className={cn('flex', 'gap-3')}>
                <FormSubmit disabled={conflicts.length > 0}>
                    <Save className={cn('size-4')} />
                    {isSubmitting ? __('Creating...') : __('Create')}
                </FormSubmit>
            </div>
        </Form>
    );
};

export default CreateProject;
