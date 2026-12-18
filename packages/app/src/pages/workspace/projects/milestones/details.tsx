import { useEffect, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { Link, Navigate, useNavigate, useParams } from 'react-router';

import { useBlockFocus } from '@busypeople/app/pages/workspace/docs/use-block-focus';
import {
    type Milestone,
    useProjectMilestones,
} from '@busypeople/app/pages/workspace/projects/milestones/context';
import {
    milestoneDetailsFormSchema,
    milestoneDetailsFormValues,
    toMilestonePatchInput,
} from '@busypeople/app/pages/workspace/projects/milestones/details-schema';
import type { MilestoneDetailsFormValues } from '@busypeople/app/pages/workspace/projects/milestones/details-schema';
import {
    isOverdue,
    MILESTONE_NAME_MAX_LENGTH,
} from '@busypeople/app/pages/workspace/projects/milestones/form';
import { useCurrentProject } from '@busypeople/app/pages/workspace/projects/project-context';
import {
    projectPath,
    useProjectHref,
} from '@busypeople/app/pages/workspace/projects/project-tab';
import { useProjectAdmin } from '@busypeople/app/pages/workspace/projects/use-project-admin';
import {
    useProjectBreadcrumb,
    useProjectPage,
} from '@busypeople/app/pages/workspace/projects/use-project-page';
import { describeError } from '@busypeople/lib/error/describe';
import {
    isConflictError,
    isNotFoundError,
} from '@busypeople/lib/error/service.error';
import { setServiceErrors } from '@busypeople/lib/form/set-service-errors';
import { DateTime } from '@busypeople/lib/time/types';
import {
    Alert,
    AlertDescription,
    AlertTitle,
} from '@busypeople/ui/components/alert';
import { Badge } from '@busypeople/ui/components/badge';
import { Button } from '@busypeople/ui/components/button';
import { Card, CardContent } from '@busypeople/ui/components/card';
import { Document } from '@busypeople/ui/components/document';
import {
    Field,
    FieldContent,
    FieldDescription,
    FieldGroup,
    FieldTitle,
} from '@busypeople/ui/components/field';
import {
    Form,
    FormDatePicker,
    FormField,
    FormRootError,
    FormSubmit,
} from '@busypeople/ui/components/form';
import { Input } from '@busypeople/ui/components/input';
import { Switch } from '@busypeople/ui/components/switch';
import useAPI from '@busypeople/ui/hooks/api/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

import { zodResolver } from '@hookform/resolvers/zod';
import { ListTodo, Save, Trash2 } from 'lucide-react';

/**
 * Milestone page (`/projects/:projectSlug/milestones/:milestoneId`): its
 * name, due date, description and state, with a link to its tasks. Admins
 * can edit it, complete or reopen it, and delete it; other members only
 * see it.
 */
const MilestoneDetails = () => {
    const { __, __n, locale } = useI18N();
    // A mention's notification leads to its block.
    useBlockFocus();
    const navigate = useNavigate();
    // Set by the create page when the milestone was created but its
    // description could not be saved.
    const { milestoneId = '' } = useParams<{ milestoneId: string }>();
    const { project, projectId, slug } = useCurrentProject();
    const { enabled, reload } = useProjectMilestones();
    const { projects: projectsApi } = useAPI();
    const { workspace } = useWorkspace();
    const { getLogger } = useLogger();
    const canAdmin = useProjectAdmin(projectId);
    const projectHref = useProjectHref();
    const listHref = projectPath(slug, 'milestones');

    const [milestone, setMilestone] = useState<Milestone | null>(null);
    const [loadError, setLoadError] = useState<'failed' | 'not-found' | null>(
        null,
    );
    // An immediate action (completion, description, deletion) is running.
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);
    // Open the description editor once, right after adding a description.

    useEffect(() => {
        if (!workspace || !enabled) return;
        let cancelled = false;
        setMilestone(null);
        setLoadError(null);
        projectsApi
            .projectsIdMilestonesMilestoneIdGet(
                workspace.id,
                projectId,
                milestoneId,
            )
            .then((res) => {
                if (!cancelled) setMilestone(res.data);
            })
            .catch((err: unknown) => {
                if (!cancelled) {
                    getLogger(
                        '@busypeople/app/pages/workspace/projects/milestones/details:useEffect',
                    ).debug('failed to load milestone', {
                        error: describeError(err),
                        milestoneId,
                        notFound: isNotFoundError(err),
                        projectId,
                    });
                    setLoadError(isNotFoundError(err) ? 'not-found' : 'failed');
                }
            });
        return () => {
            cancelled = true;
        };
    }, [projectsApi, workspace, projectId, milestoneId, enabled, getLogger]);

    const form = useForm<MilestoneDetailsFormValues>({
        defaultValues: { dueDate: undefined, name: '' },
        resolver: zodResolver(milestoneDetailsFormSchema),
    });
    const [name, dueDate] = useWatch({
        control: form.control,
        name: ['name', 'dueDate'],
    });
    const { isSubmitting } = form.formState;

    // The form starts from the milestone, and again after each save.
    useEffect(() => {
        if (milestone) form.reset(milestoneDetailsFormValues(milestone));
    }, [form, milestone]);

    const projectCrumbs = useProjectBreadcrumb();
    useProjectPage({
        breadcrumb: projectCrumbs(
            { href: listHref, label: __('Milestones') },
            { label: milestone?.name ?? __('Milestone') },
        ),
        description: null,
        title: milestone?.name ?? __('Milestone'),
    });

    if (!enabled || loadError === 'not-found') {
        return (
            <Navigate replace to={enabled ? listHref : projectHref(project)} />
        );
    }
    if (loadError) {
        return (
            <Alert variant="destructive">
                <AlertTitle>{__('Error')}</AlertTitle>
                <AlertDescription>
                    {__('Failed to load milestone.')}
                </AlertDescription>
            </Alert>
        );
    }
    if (!milestone || !workspace) {
        return null;
    }

    // Runs one change, then keeps the milestone the server returns.
    const run = async (
        change: () => Promise<{ data: Milestone }>,
        /** Error to show when the change fails. */
        failure: () => string,
    ) => {
        setSaving(true);
        setError(null);
        try {
            const res = await change();
            getLogger(
                '@busypeople/app/pages/workspace/projects/milestones/details:run',
            ).debug('milestone updated', {
                milestoneId: milestone.id,
                projectId,
            });
            setMilestone(res.data);
            reload();
        } catch (err) {
            getLogger(
                '@busypeople/app/pages/workspace/projects/milestones/details:run',
            ).debug('failed to update milestone', {
                error: describeError(err),
                milestoneId: milestone.id,
                projectId,
            });
            setError(failure());
        } finally {
            setSaving(false);
        }
    };
    const saveFailed = () => __('Failed to save milestone.');

    const patch = toMilestonePatchInput(milestone, { dueDate, name });
    // Something is being saved: the properties or an immediate action.
    const busy = saving || isSubmitting;

    const onSubmit = async (values: MilestoneDetailsFormValues) => {
        const input = toMilestonePatchInput(milestone, values);
        if (!input) return;
        const logger = getLogger(
            '@busypeople/app/pages/workspace/projects/milestones/details:onSubmit',
        );
        setError(null);
        try {
            const res = await projectsApi.projectsIdMilestonesMilestoneIdPatch(
                workspace.id,
                projectId,
                milestone.id,
                input,
            );
            logger.debug('milestone updated', {
                milestoneId: milestone.id,
                projectId,
            });
            setMilestone(res.data);
            reload();
        } catch (err) {
            logger.debug('failed to update milestone', {
                conflict: isConflictError(err),
                error: describeError(err),
                milestoneId: milestone.id,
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
                form.setError('root', { message: saveFailed() });
            }
        }
    };

    const setCompleted = (completed: boolean) =>
        void run(
            () =>
                projectsApi.projectsIdMilestonesMilestoneIdCompletedPut(
                    workspace.id,
                    projectId,
                    milestone.id,
                    { completed },
                ),
            saveFailed,
        );

    const remove = async () => {
        setSaving(true);
        setError(null);
        try {
            await projectsApi.projectsIdMilestonesMilestoneIdDelete(
                workspace.id,
                projectId,
                milestone.id,
            );
            getLogger(
                '@busypeople/app/pages/workspace/projects/milestones/details:remove',
            ).debug('milestone deleted', {
                milestoneId: milestone.id,
                projectId,
            });
            reload();
            navigate(listHref, { replace: true });
        } catch (err) {
            getLogger(
                '@busypeople/app/pages/workspace/projects/milestones/details:remove',
            ).debug('failed to delete milestone', {
                error: describeError(err),
                milestoneId: milestone.id,
                projectId,
            });
            setError(__('Failed to delete milestone.'));
            setSaving(false);
        }
    };

    const dueLabel = milestone.due_date
        ? DateTime.fromISO(milestone.due_date)
              .setLocale(locale?.luxonCode ?? 'en-US')
              .toLocaleString(DateTime.DATE_MED)
        : __('No due date');

    return (
        <div className={cn('flex', 'flex-col', 'gap-6', 'w-full')}>
            <div className={cn('flex', 'flex-wrap', 'gap-3', 'items-center')}>
                <Badge
                    variant={milestone.completed_at ? 'secondary' : 'outline'}
                >
                    {milestone.completed_at ? __('Completed') : __('Open')}
                </Badge>
                <span
                    className={cn(
                        'text-sm',
                        isOverdue(milestone)
                            ? 'text-destructive'
                            : 'text-muted-foreground',
                    )}
                >
                    {milestone.due_date ? __('Due %s', dueLabel) : dueLabel}
                </span>
                {milestone.tasks_count > 0 && (
                    <Button
                        asChild
                        className={cn('ml-auto')}
                        size="sm"
                        variant="outline"
                    >
                        <Link
                            to={`${projectPath(slug, 'tasks')}?milestone=${milestone.id}`}
                        >
                            <ListTodo />
                            {__n(
                                'View %d task',
                                'View %d tasks',
                                milestone.tasks_count,
                                milestone.tasks_count,
                            )}
                        </Link>
                    </Button>
                )}
            </div>

            {error && (
                <Alert variant="destructive">
                    <AlertTitle>{__('Error')}</AlertTitle>
                    <AlertDescription>{error}</AlertDescription>
                </Alert>
            )}

            <Card>
                <CardContent>
                    <FieldGroup>
                        {canAdmin && (
                            <>
                                {/* `contents`: the fields stay laid out by the field group. */}
                                <Form
                                    className={cn('contents')}
                                    form={form}
                                    onSubmit={onSubmit}
                                >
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
                                                disabled={busy}
                                                id={id}
                                                maxLength={
                                                    MILESTONE_NAME_MAX_LENGTH
                                                }
                                                required={required}
                                            />
                                        )}
                                    </FormField>
                                    <FormDatePicker
                                        clearLabel={__('Clear due date')}
                                        control={form.control}
                                        controlClassName={cn('max-w-sm')}
                                        label={__('Due date')}
                                        name="dueDate"
                                    />
                                    <FormRootError />
                                    <div>
                                        <FormSubmit
                                            disabled={busy || !patch}
                                            size="sm"
                                        >
                                            <Save />
                                            {__('Save')}
                                        </FormSubmit>
                                    </div>
                                </Form>
                                <Field orientation="horizontal">
                                    <FieldContent>
                                        <FieldTitle>
                                            {__('Completed')}
                                        </FieldTitle>
                                        <FieldDescription>
                                            {__(
                                                'Mark the milestone as reached. Its tasks are not changed.',
                                            )}
                                        </FieldDescription>
                                    </FieldContent>
                                    <Switch
                                        checked={!!milestone.completed_at}
                                        disabled={busy}
                                        onCheckedChange={setCompleted}
                                    />
                                </Field>
                            </>
                        )}

                        <Field>
                            <FieldTitle>{__('Description')}</FieldTitle>
                            {milestone.description_document ? (
                                <Document
                                    canEdit={canAdmin}
                                    documentId={milestone.description_document}
                                    key={milestone.description_document}
                                    placeholder={__('Add some details…')}
                                    profile="milestone_description"
                                    taskDefaults={{
                                        milestone: milestone.id,
                                        project: milestone.project,
                                    }}
                                />
                            ) : (
                                <p
                                    className={cn(
                                        'italic',
                                        'text-muted-foreground',
                                        'text-sm',
                                    )}
                                >
                                    {__('No description.')}
                                </p>
                            )}
                        </Field>
                    </FieldGroup>
                </CardContent>
            </Card>

            {canAdmin && (
                <div>
                    <Button
                        confirmOnClick={{
                            message: __(
                                'Its tasks are kept and no longer belong to a milestone. Boards stop filtering on it.',
                            ),
                            title: __('Delete this milestone?'),
                        }}
                        disabled={busy}
                        variant="destructive"
                        onClick={() => void remove()}
                    >
                        <Trash2 />
                        {__('Delete milestone')}
                    </Button>
                </div>
            )}
        </div>
    );
};

export default MilestoneDetails;
