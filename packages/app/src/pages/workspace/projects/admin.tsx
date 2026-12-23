import React, { useState } from 'react';
import { Controller, useForm, useFormState, useWatch } from 'react-hook-form';
import { Link, useNavigate } from 'react-router';

import { useIsWorkspaceAdmin } from '@busypeople/app/layouts/use-workspace-admin';
import { StartHereEditor } from '@busypeople/app/pages/workspace/docs/start-here-editor';
import {
    isProjectAdminDirty,
    projectAdminFormValues,
    projectAdminSchema,
    toProjectPatchInput,
} from '@busypeople/app/pages/workspace/projects/admin-schema';
import type { ProjectAdminFormValues } from '@busypeople/app/pages/workspace/projects/admin-schema';
import { ProjectMoveCard } from '@busypeople/app/pages/workspace/projects/move-card';
import { useCurrentProject } from '@busypeople/app/pages/workspace/projects/project-context';
import { ProjectStatusesCard } from '@busypeople/app/pages/workspace/projects/project-statuses-card';
import {
    projectPath,
    useProjectHref,
} from '@busypeople/app/pages/workspace/projects/project-tab';
import {
    sprintSettingsErrors,
    sprintSettingsShiftDates,
} from '@busypeople/app/pages/workspace/projects/sprints/form';
import { SprintSettingsFields } from '@busypeople/app/pages/workspace/projects/sprints/settings-fields';
import { useProjectAdminStatus } from '@busypeople/app/pages/workspace/projects/use-project-admin';
import {
    useProjectBreadcrumb,
    useProjectPage,
} from '@busypeople/app/pages/workspace/projects/use-project-page';
import { describeError } from '@busypeople/lib/error/describe';
import {
    getServiceError,
    isConflictError,
} from '@busypeople/lib/error/service.error';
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
    FormField,
    FormSubmit,
    FormSwitch,
} from '@busypeople/ui/components/form';
import { Input } from '@busypeople/ui/components/input';
import { LucideIconPicker } from '@busypeople/ui/components/lucide-icon-picker';
import { ProjectDeleteDialog } from '@busypeople/ui/components/project-delete-dialog';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import { Textarea } from '@busypeople/ui/components/textarea';
import useAPI from '@busypeople/ui/hooks/api/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

import { zodResolver } from '@hookform/resolvers/zod';
import { Archive, ArchiveRestore, Save, Tags, Trash2 } from 'lucide-react';
import { toast } from 'sonner';

const ProjectAdmin = () => {
    const { __, __p } = useI18N();
    const navigate = useNavigate();
    const {
        project: currentProject,
        projectId: id,
        setProject: setCurrentProject,
    } = useCurrentProject();
    const { projects: projectsApi } = useAPI();
    const { workspace } = useWorkspace();
    const { getLogger } = useLogger();

    // Kept up to date by the project route; replaced after a save.
    const project = currentProject;

    // The real role: an archived project's admins come here to unarchive it.
    const permission = useProjectAdminStatus(id, { ignoreArchived: true });
    const archived = !!currentProject.archived_at;
    const [archiving, setArchiving] = useState(false);
    const [archiveError, setArchiveError] = useState<null | string>(null);

    const setArchived = async (next: boolean) => {
        if (!workspace || !id) return;
        setArchiving(true);
        setArchiveError(null);
        try {
            const res = next
                ? await projectsApi.projectsIdArchivePost(workspace.id, id)
                : await projectsApi.projectsIdUnarchivePost(workspace.id, id);
            // Every project page follows: read-only, or editable again.
            setCurrentProject(res.data);
        } catch (err) {
            getLogger(
                '@busypeople/app/pages/workspace/projects/admin:setArchived',
            ).debug('failed to change the archived state', {
                archived: next,
                error: describeError(err),
                projectId: id,
            });
            setArchiveError(
                next
                    ? __('The project could not be archived.')
                    : __('The project could not be unarchived.'),
            );
        } finally {
            setArchiving(false);
        }
    };

    // Deleting the project, for good: workspace admins only (by
    // membership, as the server checks it).
    const workspaceAdmin = useIsWorkspaceAdmin({ instanceAdmins: false });
    const [deleteOpen, setDeleteOpen] = useState(false);
    const deleteProject = async () => {
        if (!workspace || !id) return;
        try {
            await projectsApi.projectsIdDelete(workspace.id, id);
        } catch (err) {
            getLogger(
                '@busypeople/app/pages/workspace/projects/admin:deleteProject',
            ).debug('failed to delete the project', {
                error: describeError(err),
                projectId: id,
            });
            throw err;
        }
        // One notice, should the project's live event say it too.
        toast(__('This project was deleted.'), {
            id: `project-deleted-${id}`,
        });
        navigate('/projects', { replace: true });
    };

    // Not allowed to administrate: back to the project, on its last tab.
    const projectHref = useProjectHref();
    React.useEffect(() => {
        if (permission === 'denied' && id) {
            navigate(projectHref(currentProject), { replace: true });
        }
    }, [permission, id, navigate, projectHref, currentProject]);

    const form = useForm<ProjectAdminFormValues>({
        defaultValues: projectAdminFormValues(currentProject),
        resolver: zodResolver(projectAdminSchema),
    });
    const { errors, isSubmitted, isSubmitting } = useFormState({
        control: form.control,
    });
    const values = useWatch({
        control: form.control,
    }) as ProjectAdminFormValues;
    // Refill the form whenever the project is loaded or saved.
    React.useEffect(() => {
        form.reset(projectAdminFormValues(project));
    }, [project, form]);

    const projectDirty = isProjectAdminDirty(values, project);
    const sprintErrors = sprintSettingsErrors(values.sprints);

    const saveProject = async (submitted: ProjectAdminFormValues) => {
        if (!workspace || !id) {
            return;
        }
        try {
            const res = await projectsApi.projectsIdPatch(
                workspace.id,
                id,
                toProjectPatchInput(submitted, project),
            );
            // Every project page shows the new name; a new slug moves the
            // URL (see project-route.tsx).
            getLogger(
                '@busypeople/app/pages/workspace/projects/admin:saveProject',
            ).debug('project updated', {
                projectId: id,
            });
            setCurrentProject(res.data);
        } catch (err) {
            getLogger(
                '@busypeople/app/pages/workspace/projects/admin:saveProject',
            ).debug('failed to update project', {
                conflict: isConflictError(err),
                error: describeError(err),
                projectId: id,
            });
            // A conflict is on the name or, when the API says so, the slug.
            const slugTaken = getServiceError(err)?.fields?.slug !== undefined;
            const handled = setServiceErrors(form, err, {
                conflict: slugTaken
                    ? {
                          field: 'slug',
                          message: __(
                              'A project with this slug already exists.',
                          ),
                      }
                    : {
                          field: 'name',
                          message: __(
                              'A project with this name already exists.',
                          ),
                      },
            });
            if (!handled) {
                form.setError('root', {
                    message: __('Failed to save project.'),
                });
            }
        }
    };

    const projectCrumbs = useProjectBreadcrumb();
    useProjectPage({
        breadcrumb: projectCrumbs({ label: __('Admin') }),
        description: __('Manage project properties, task statuses and labels.'),
        title: __('Project admin'),
    });

    if (permission !== 'allowed') {
        return (
            <div
                className={cn(
                    'flex',
                    'flex-col',
                    'gap-3',
                    'min-h-0',
                    'p-4',
                    'w-full',
                )}
            >
                <Skeleton className={cn('h-4', 'w-48')} />
                <Skeleton className={cn('h-4', 'w-32')} />
                <Skeleton className={cn('h-4', 'w-40')} />
            </div>
        );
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
            {/* Read-only while archived: every control in it is off. */}
            <fieldset
                className={cn('contents')}
                data-slot="project-admin-editing"
                disabled={archived}
            >
                <Card>
                    <CardHeader>
                        <CardTitle>{__('Properties')}</CardTitle>
                        <CardDescription>
                            {__('Project informations.')}
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <Form form={form} onSubmit={saveProject}>
                            <FieldGroup>
                                <FormField
                                    control={form.control}
                                    description={__(
                                        'Display name of the project.',
                                    )}
                                    label={__('Name')}
                                    name="name"
                                    required
                                >
                                    {({
                                        field,
                                        id: inputId,
                                        invalid,
                                        required,
                                    }) => (
                                        <Input
                                            {...field}
                                            aria-invalid={invalid}
                                            className={cn('max-w-sm')}
                                            id={inputId}
                                            maxCharacters={128}
                                            required={required}
                                        />
                                    )}
                                </FormField>

                                <FormField
                                    control={form.control}
                                    description={__(
                                        "The part of the project's address after /projects/: lowercase letters, digits and single hyphens. Links with the old address stop working.",
                                    )}
                                    label={__('Slug')}
                                    name="slug"
                                    required
                                >
                                    {({
                                        field,
                                        id: inputId,
                                        invalid,
                                        required,
                                    }) => (
                                        <Input
                                            {...field}
                                            aria-invalid={invalid}
                                            autoCapitalize="none"
                                            autoComplete="off"
                                            className={cn('max-w-sm')}
                                            id={inputId}
                                            maxCharacters={128}
                                            required={required}
                                            spellCheck={false}
                                        />
                                    )}
                                </FormField>

                                <FormField
                                    control={form.control}
                                    description={__(
                                        'A short description of the project.',
                                    )}
                                    label={__('Description')}
                                    name="description"
                                >
                                    {({ field, id: inputId, invalid }) => (
                                        <Textarea
                                            {...field}
                                            aria-invalid={invalid}
                                            className={cn('max-w-sm')}
                                            id={inputId}
                                            maxCharacters={1024}
                                            rows={3}
                                        />
                                    )}
                                </FormField>

                                <FormField
                                    control={form.control}
                                    description={__(
                                        'Pick a Lucide icon for this project. Leave empty for the default.',
                                    )}
                                    label={__('Icon')}
                                    name="lucide_icon"
                                >
                                    {({ field }) => (
                                        <LucideIconPicker
                                            className={cn('max-w-sm')}
                                            value={field.value || undefined}
                                            onValueChange={(v) =>
                                                field.onChange(v ?? '')
                                            }
                                        />
                                    )}
                                </FormField>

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
                                            shiftWarning={sprintSettingsShiftDates(
                                                field.value,
                                                project,
                                            )}
                                            showMissing={isSubmitted}
                                            values={field.value}
                                            onChange={field.onChange}
                                        />
                                    )}
                                />

                                {errors.root?.message && (
                                    <Alert variant="destructive">
                                        <AlertTitle>{__('Error')}</AlertTitle>
                                        <AlertDescription>
                                            {errors.root.message}
                                        </AlertDescription>
                                    </Alert>
                                )}

                                <div className={cn('flex', 'gap-3')}>
                                    <FormSubmit disabled={!projectDirty}>
                                        <Save className={cn('size-4')} />
                                        {isSubmitting
                                            ? __('Saving...')
                                            : __('Save')}
                                    </FormSubmit>
                                </div>
                            </FieldGroup>
                        </Form>
                    </CardContent>
                </Card>

                <ProjectStatusesCard archived={archived} />

                <Card data-slot="project-start-here">
                    <CardHeader>
                        <CardTitle>{__('Pages to read first')}</CardTitle>
                        <CardDescription>
                            {__(
                                'Newcomers in this project read these on their Home, after the workspace’s, in this order.',
                            )}
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <StartHereEditor
                            list={{
                                list: () =>
                                    projectsApi.projectsIdStartHereGet(
                                        workspace?.id ?? '',
                                        currentProject.id,
                                        true,
                                    ),
                                order: (ids) =>
                                    projectsApi.projectsIdStartHereOrderPut(
                                        workspace?.id ?? '',
                                        currentProject.id,
                                        { ids },
                                    ),
                                pin: (documentId) =>
                                    projectsApi.projectsIdStartHereDocumentIdPut(
                                        workspace?.id ?? '',
                                        currentProject.id,
                                        documentId,
                                    ),
                                unpin: (documentId) =>
                                    projectsApi.projectsIdStartHereDocumentIdDelete(
                                        workspace?.id ?? '',
                                        currentProject.id,
                                        documentId,
                                    ),
                            }}
                            listKey={currentProject.id}
                        />
                    </CardContent>
                </Card>

                <Card data-slot="project-labels-link">
                    <CardHeader>
                        <CardTitle>{__p('labels', 'Labels')}</CardTitle>
                        <CardDescription>
                            {__(
                                'The categories and values tasks are labelled with, on their own page.',
                            )}
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <Button asChild size="sm" variant="outline">
                            <Link
                                to={projectPath(currentProject.slug, 'labels')}
                            >
                                <Tags aria-hidden />
                                {__('Manage labels')}
                            </Link>
                        </Button>
                    </CardContent>
                </Card>
            </fieldset>

            <ProjectMoveCard />

            <Card data-slot="project-archive">
                <CardHeader>
                    <CardTitle>{__p('project-settings', 'Archive')}</CardTitle>
                    <CardDescription>
                        {archived
                            ? __(
                                  'This project is archived: everything in it is read-only. Unarchiving makes it editable again.',
                              )
                            : __(
                                  'Archiving makes the whole project read-only and hides it from the project list. Nothing is deleted, and it can be unarchived.',
                              )}
                    </CardDescription>
                </CardHeader>
                <CardContent className={cn('flex', 'flex-col', 'gap-3')}>
                    {archiveError && (
                        <Alert variant="destructive">
                            <AlertDescription>{archiveError}</AlertDescription>
                        </Alert>
                    )}
                    {archived ? (
                        <Button
                            className={cn('w-fit')}
                            disabled={archiving}
                            type="button"
                            onClick={() => void setArchived(false)}
                        >
                            <ArchiveRestore className={cn('size-4')} />
                            {__('Unarchive project')}
                        </Button>
                    ) : (
                        <Button
                            className={cn('w-fit')}
                            confirmOnClick={{
                                message: __(
                                    '%s becomes read-only for everyone: its tasks, boards, milestones, sprints, settings and documents. It can be unarchived later.',
                                    project.name,
                                ),
                                title: __('Archive this project?'),
                            }}
                            disabled={archiving}
                            type="button"
                            variant="outline"
                            onClick={() => void setArchived(true)}
                        >
                            <Archive className={cn('size-4')} />
                            {__('Archive project')}
                        </Button>
                    )}
                </CardContent>
            </Card>

            {workspaceAdmin && (
                <Card data-slot="project-delete">
                    <CardHeader>
                        <CardTitle>
                            {__p('project-settings', 'Delete')}
                        </CardTitle>
                        <CardDescription>
                            {__(
                                'Deleting the project removes it for everyone, with its tasks, boards, milestones, sprints and labels. It cannot be undone. The pages in its folder go to the trash.',
                            )}
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <Button
                            className={cn('w-fit')}
                            type="button"
                            variant="destructive"
                            onClick={() => setDeleteOpen(true)}
                        >
                            <Trash2 className={cn('size-4')} />
                            {__('Delete project')}
                        </Button>
                        <ProjectDeleteDialog
                            open={deleteOpen}
                            projectName={currentProject.name}
                            onConfirm={deleteProject}
                            onOpenChange={setDeleteOpen}
                        />
                    </CardContent>
                </Card>
            )}
        </div>
    );
};

export default ProjectAdmin;
