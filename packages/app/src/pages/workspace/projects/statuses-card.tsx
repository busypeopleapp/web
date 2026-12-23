import React, { useState } from 'react';
import {
    type Control,
    Controller,
    type FieldErrors,
    useForm,
    useFormState,
    useWatch,
} from 'react-hook-form';

import {
    isTaskStatusDirty,
    isTaskStatusUnreachable,
    taskStatusFormValues,
    taskStatusSchema,
    toggleTaskStatusId,
    toTaskStatusPatchInput,
    toTaskStatusPostInput,
} from '@busypeople/app/pages/workspace/projects/admin-schema';
import type { TaskStatusFormValues } from '@busypeople/app/pages/workspace/projects/admin-schema';
import { StatusGraphEditor } from '@busypeople/app/pages/workspace/projects/status-graph-editor';
import {
    buildInitialEdges,
    buildInitialNodes,
    type GraphNode,
} from '@busypeople/app/pages/workspace/projects/status-graph-model';
import type { IStatusesApi } from '@busypeople/app/pages/workspace/projects/statuses-api';
import { useTellOpenTasks } from '@busypeople/app/pages/workspace/projects/use-tell-open-tasks';
import { describeError } from '@busypeople/lib/error/describe';
import { isConflictError } from '@busypeople/lib/error/service.error';
import { setServiceErrors } from '@busypeople/lib/form/set-service-errors';
import type { StatusesrestTaskStatusOutput } from '@busypeople/server/client/api';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '@busypeople/ui/components/alert-dialog';
import { Button } from '@busypeople/ui/components/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@busypeople/ui/components/card';
import { ColorPicker } from '@busypeople/ui/components/color-picker';
import { Form, FormSubmit } from '@busypeople/ui/components/form';
import { Input } from '@busypeople/ui/components/input';
import { Label } from '@busypeople/ui/components/label';
import { Switch } from '@busypeople/ui/components/switch';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useStorage from '@busypeople/ui/hooks/storage/use';
import { cn } from '@busypeople/ui/lib/utils';

import { zodResolver } from '@hookform/resolvers/zod';
import type { Edge } from '@xyflow/react';
import { Plus, Save, Trash2 } from 'lucide-react';

type Status = StatusesrestTaskStatusOutput;

/**
 * Returns true only when the visual graph editor is appropriate:
 * - viewport ≥ lg (1024px)
 * - a fine pointer is available (mouse / trackpad / stylus). `any-pointer`
 *   matches even if touch is also available — the user just needs access to
 *   a mouse, regardless of whether the device also has a touchscreen.
 *
 * AT detection isn't reliable in browsers; the toggle is the escape hatch.
 *
 * When false, the classic editor is the sole option and the toggle is hidden.
 */
function useCanShowVisualEditor(): boolean {
    const [canShow, setCanShow] = React.useState(() => {
        if (typeof window === 'undefined') return false;
        return (
            window.matchMedia('(min-width: 1024px)').matches &&
            window.matchMedia('(any-pointer: fine)').matches
        );
    });
    React.useEffect(() => {
        if (typeof window === 'undefined') return;
        const queries = [
            window.matchMedia('(min-width: 1024px)'),
            window.matchMedia('(any-pointer: fine)'),
        ];
        const update = () => {
            setCanShow(queries.every((q) => q.matches));
        };
        update();
        for (const q of queries) {
            q.addEventListener('change', update);
        }
        return () => {
            for (const q of queries) {
                q.removeEventListener('change', update);
            }
        };
    }, []);
    return canShow;
}

interface IStatusesCardProps {
    /** Changes the statuses; null shows them read-only, as a list. */
    api: IStatusesApi | null;
    /** Above the statuses: notes, controls. */
    children?: React.ReactNode;
    description: React.ReactNode;
    /** After a change here: the statuses are read again. */
    onChanged: () => void;
    statuses: Status[];
}

/**
 * The "Task statuses" card of a project's or a group's settings: the
 * statuses as a list of forms, or as a graph (on a large screen with a
 * mouse, when chosen), to add, change and delete them.
 */
export function StatusesCard({
    api,
    children,
    description,
    onChanged,
    statuses,
}: IStatusesCardProps) {
    const { __ } = useI18N();
    const { getLogger } = useLogger();
    const store = useStorage();

    const [graphNodes, setGraphNodes] = useState<GraphNode[]>(() =>
        buildInitialNodes([]),
    );
    const [graphEdges, setGraphEdges] = useState<Edge[]>(() =>
        buildInitialEdges([]),
    );
    React.useEffect(() => {
        setGraphNodes((prev) => {
            const prevById = new Map(prev.map((n) => [n.id, n]));
            return buildInitialNodes(statuses).map((n) => {
                if (n.type !== 'status') {
                    return n;
                }
                const existing = prevById.get(n.id);
                return existing ? { ...n, position: existing.position } : n;
            });
        });
        setGraphEdges(buildInitialEdges(statuses));
    }, [statuses]);

    const canShowVisualEditor = useCanShowVisualEditor();
    const [useVisualStatusEditor, setUseVisualStatusEditor] = useState(
        store.getOrDefault('use-visual-status-editor', true),
    );
    // Storage opt-in only matters when the device can show the visual
    // editor. Read-only statuses show as a list.
    const showVisualEditor =
        !!api && canShowVisualEditor && useVisualStatusEditor;

    return (
        <Card data-slot="task-statuses">
            <CardHeader>
                <div
                    className={cn(
                        'flex',
                        'gap-4',
                        'items-start',
                        'justify-between',
                    )}
                >
                    <div className={cn('flex', 'flex-col', 'gap-1.5')}>
                        <CardTitle>{__('Task statuses')}</CardTitle>
                        <CardDescription>{description}</CardDescription>
                    </div>
                    {api && canShowVisualEditor && (
                        <div className={cn('flex', 'gap-2', 'items-center')}>
                            <Label htmlFor="visual-status-editor-toggle">
                                {__('Graph view')}
                            </Label>
                            <Switch
                                checked={useVisualStatusEditor}
                                id="visual-status-editor-toggle"
                                onCheckedChange={(v) => {
                                    getLogger(
                                        '@busypeople/app/pages/workspace/projects/statuses-card:onVisualEditorChange',
                                    ).debug('status editor view switched', {
                                        visual: v,
                                    });
                                    setUseVisualStatusEditor(v);
                                    store.set(
                                        'use-visual-status-editor',
                                        v,
                                        null,
                                    );
                                }}
                            />
                        </div>
                    )}
                </div>
            </CardHeader>
            <CardContent className={cn('flex', 'flex-col', 'gap-4')}>
                {children}
                {showVisualEditor ? (
                    <StatusGraphEditor
                        api={api}
                        edges={graphEdges}
                        nodes={graphNodes}
                        statuses={statuses}
                        onEdgesChange={setGraphEdges}
                        onNodesChange={setGraphNodes}
                        onSaved={onChanged}
                    />
                ) : (
                    <div className={cn('flex', 'flex-col', 'gap-4')}>
                        {statuses.length === 0 ? (
                            <p
                                className={cn(
                                    'text-muted-foreground',
                                    'text-sm',
                                )}
                            >
                                {__('No task statuses defined yet.')}
                            </p>
                        ) : (
                            <ul className={cn('flex', 'flex-col', 'gap-3')}>
                                {statuses.map((status) => (
                                    <li key={status.id}>
                                        <StatusRow
                                            allStatuses={statuses}
                                            api={api}
                                            status={status}
                                            onChanged={onChanged}
                                        />
                                    </li>
                                ))}
                            </ul>
                        )}

                        {api && (
                            <NewStatusForm
                                allStatuses={statuses}
                                api={api}
                                onCreated={onChanged}
                            />
                        )}
                    </div>
                )}
            </CardContent>
        </Card>
    );
}

interface IStatusRowProps {
    allStatuses: Status[];
    /** Null: read-only. */
    api: IStatusesApi | null;
    onChanged: () => void;
    status: Status;
}

/**
 * The message under a status form: the name's or color's error, else the
 * form-level one. The unreachable status has its own hint.
 */
function statusFormError(
    errors: FieldErrors<TaskStatusFormValues>,
): string | undefined {
    return (
        errors.name?.message ?? errors.color?.message ?? errors.root?.message
    );
}

/** The switch of a status that completes the tasks reaching it. */
function CompletesField({
    control,
    id,
}: {
    control: Control<TaskStatusFormValues>;
    id: string;
}) {
    const { __ } = useI18N();
    return (
        <Controller
            control={control}
            name="completes"
            render={({ field }) => (
                <div className={cn('flex', 'gap-2', 'items-center')}>
                    <Switch
                        checked={field.value}
                        id={id}
                        onCheckedChange={field.onChange}
                    />
                    <Label className={cn('shrink-0')} htmlFor={id}>
                        {__('Completes the task')}
                    </Label>
                    <span
                        className={cn(
                            'ml-1',
                            'text-muted-foreground',
                            'text-xs',
                        )}
                    >
                        {__(
                            'A task moved here is completed, and reopened when it leaves.',
                        )}
                    </span>
                </div>
            )}
        />
    );
}

function StatusRow({ allStatuses, api, onChanged, status }: IStatusRowProps) {
    const { __ } = useI18N();
    const { getLogger } = useLogger();
    const tellOpenTasks = useTellOpenTasks();

    const form = useForm<TaskStatusFormValues>({
        defaultValues: taskStatusFormValues(status),
        resolver: zodResolver(taskStatusSchema),
    });
    const { errors } = useFormState({ control: form.control });
    const values = useWatch({ control: form.control }) as TaskStatusFormValues;

    React.useEffect(() => {
        form.reset(taskStatusFormValues(status));
    }, [status, form]);

    const otherStatuses = allStatuses.filter((s) => s.id !== status.id);
    const wouldBeUnreachable = isTaskStatusUnreachable(values);
    const dirty = isTaskStatusDirty(values, status);
    const error = statusFormError(errors);

    const save = async (submitted: TaskStatusFormValues) => {
        if (!api) {
            return;
        }
        try {
            const res = await api.update(
                status.id,
                toTaskStatusPatchInput(submitted),
            );
            tellOpenTasks(res.data);
            getLogger(
                '@busypeople/app/pages/workspace/projects/statuses-card:StatusRow.save',
            ).debug('status updated', {
                ...api.owner,
                statusId: status.id,
            });
            onChanged();
        } catch (err) {
            getLogger(
                '@busypeople/app/pages/workspace/projects/statuses-card:StatusRow.save',
            ).debug('failed to update status', {
                ...api.owner,
                conflict: isConflictError(err),
                error: describeError(err),
                statusId: status.id,
            });
            const handled = setServiceErrors(form, err, {
                conflict: {
                    field: 'name',
                    message: __('A status with this name already exists.'),
                },
            });
            if (!handled) {
                form.setError('root', {
                    message: __('Failed to save status.'),
                });
            }
        }
    };

    return (
        <Form
            className={cn(
                'border',
                'flex',
                'flex-col',
                'gap-5',
                'p-3',
                'rounded-md',
            )}
            form={form}
            onSubmit={save}
        >
            <fieldset
                className={cn('contents')}
                data-slot="status-row-fields"
                disabled={!api}
            >
                <div
                    className={cn('flex', 'flex-wrap', 'gap-2', 'items-start')}
                >
                    <Controller
                        control={form.control}
                        name="name"
                        render={({ field, fieldState }) => (
                            <Input
                                {...field}
                                aria-invalid={fieldState.invalid}
                                aria-label={__('Status name')}
                                className={cn('flex-1', 'min-w-32')}
                                maxCharacters={64}
                            />
                        )}
                    />
                    <Controller
                        control={form.control}
                        name="color"
                        render={({ field }) => (
                            <ColorPicker
                                className={cn('w-48')}
                                value={field.value}
                                onValueChange={field.onChange}
                            />
                        )}
                    />
                    {api && (
                        <div className={cn('flex', 'gap-1', 'ml-auto')}>
                            <FormSubmit
                                disabled={!dirty || wouldBeUnreachable}
                                size="sm"
                            >
                                <Save className={cn('size-4')} />
                                {__('Save')}
                            </FormSubmit>
                            <DeleteStatusButton
                                allStatuses={allStatuses}
                                api={api}
                                status={status}
                                onDeleted={onChanged}
                            />
                        </div>
                    )}
                </div>

                <Controller
                    control={form.control}
                    name="from_todo"
                    render={({ field }) => (
                        <div className={cn('flex', 'gap-2', 'items-center')}>
                            <Switch
                                checked={field.value}
                                id={`status-${status.id}-from-todo`}
                                onCheckedChange={field.onChange}
                            />
                            <Label htmlFor={`status-${status.id}-from-todo`}>
                                {__('From todo')}
                            </Label>
                            <span
                                className={cn(
                                    'text-muted-foreground',
                                    'text-xs',
                                    'ml-1',
                                )}
                            >
                                {__(
                                    'Allow tasks with no status to transition into this one.',
                                )}
                            </span>
                        </div>
                    )}
                />

                <CompletesField
                    control={form.control}
                    id={`status-${status.id}-completes`}
                />

                <div className={cn('flex', 'flex-col', 'gap-1')}>
                    <p
                        className={cn(
                            'font-medium',
                            'text-muted-foreground',
                            'text-xs',
                        )}
                    >
                        {__('Reachable from')}
                    </p>
                    {otherStatuses.length === 0 ? (
                        <p className={cn('text-muted-foreground', 'text-xs')}>
                            {__('No other statuses to pick from yet.')}
                        </p>
                    ) : (
                        <Controller
                            control={form.control}
                            name="after_statuses"
                            render={({ field }) => (
                                <StatusChips
                                    selected={field.value}
                                    statuses={otherStatuses}
                                    onToggle={(afterId) =>
                                        field.onChange(
                                            toggleTaskStatusId(
                                                field.value,
                                                afterId,
                                            ),
                                        )
                                    }
                                />
                            )}
                        />
                    )}
                </div>

                {wouldBeUnreachable && (
                    <p
                        className={cn('text-destructive', 'text-sm')}
                        data-slot="status-unreachable-hint"
                    >
                        {__(
                            'This status would be unreachable. Either allow it from todo or pick at least one preceding status.',
                        )}
                    </p>
                )}
                {error && (
                    <p className={cn('text-destructive', 'text-sm')}>{error}</p>
                )}
            </fieldset>
        </Form>
    );
}

interface IStatusChipsProps {
    onToggle: (statusId: string) => void;
    selected: string[];
    statuses: Status[];
}

/** The statuses a status is reachable from, each a toggle chip. */
function StatusChips({ onToggle, selected, statuses }: IStatusChipsProps) {
    return (
        <div className={cn('flex', 'flex-wrap', 'gap-1.5')}>
            {statuses.map((s) => {
                const isSelected = selected.includes(s.id);
                return (
                    <button
                        aria-pressed={isSelected}
                        className={cn(
                            'border',
                            'px-2',
                            'py-1',
                            'rounded-full',
                            'text-xs',
                            'transition-colors',

                            isSelected
                                ? 'bg-primary text-primary-foreground border-primary'
                                : 'bg-background hover:bg-accent',
                        )}
                        key={s.id}
                        type="button"
                        onClick={() => onToggle(s.id)}
                    >
                        {s.name}
                    </button>
                );
            })}
        </div>
    );
}

interface INewStatusFormProps {
    allStatuses: Status[];
    api: IStatusesApi;
    onCreated: () => void;
}

function NewStatusForm({ allStatuses, api, onCreated }: INewStatusFormProps) {
    const { __ } = useI18N();
    const { getLogger } = useLogger();

    const form = useForm<TaskStatusFormValues>({
        defaultValues: taskStatusFormValues(),
        resolver: zodResolver(taskStatusSchema),
    });
    const { errors } = useFormState({ control: form.control });
    const values = useWatch({ control: form.control }) as TaskStatusFormValues;

    const wouldBeUnreachable = isTaskStatusUnreachable(values);
    const error = statusFormError(errors);

    const create = async (submitted: TaskStatusFormValues) => {
        try {
            const res = await api.create(toTaskStatusPostInput(submitted));
            getLogger(
                '@busypeople/app/pages/workspace/projects/statuses-card:NewStatusForm.create',
            ).debug('status created', {
                ...api.owner,
                statusId: res.data.id,
            });
            form.reset(taskStatusFormValues());
            onCreated();
        } catch (err) {
            getLogger(
                '@busypeople/app/pages/workspace/projects/statuses-card:NewStatusForm.create',
            ).debug('failed to create status', {
                ...api.owner,
                conflict: isConflictError(err),
                error: describeError(err),
            });
            const handled = setServiceErrors(form, err, {
                conflict: {
                    field: 'name',
                    message: __('A status with this name already exists.'),
                },
            });
            if (!handled) {
                form.setError('root', {
                    message: __('Failed to create status.'),
                });
            }
        }
    };

    return (
        <Form
            className={cn(
                'border',
                'border-dashed',
                'flex',
                'flex-col',
                'gap-5',
                'p-3',
                'rounded-md',
            )}
            form={form}
            onSubmit={create}
        >
            <div className={cn('flex', 'flex-wrap', 'gap-2', 'items-start')}>
                <Controller
                    control={form.control}
                    name="name"
                    render={({ field, fieldState }) => (
                        <Input
                            {...field}
                            aria-invalid={fieldState.invalid}
                            aria-label={__('New status name')}
                            className={cn('flex-1', 'min-w-32')}
                            maxCharacters={64}
                            placeholder={__('New status name')}
                        />
                    )}
                />
                <Controller
                    control={form.control}
                    name="color"
                    render={({ field }) => (
                        <ColorPicker
                            className={cn('w-48')}
                            value={field.value}
                            onValueChange={field.onChange}
                        />
                    )}
                />
                <FormSubmit
                    className={cn('ml-auto')}
                    disabled={wouldBeUnreachable}
                    size="sm"
                >
                    <Plus className={cn('size-4')} />
                    {__('Add status')}
                </FormSubmit>
            </div>

            <Controller
                control={form.control}
                name="from_todo"
                render={({ field }) => (
                    <div className={cn('flex', 'gap-2', 'items-center')}>
                        <Switch
                            checked={field.value}
                            id="new-status-from-todo"
                            onCheckedChange={field.onChange}
                        />
                        <Label htmlFor="new-status-from-todo">
                            {__('From todo')}
                        </Label>
                    </div>
                )}
            />

            <CompletesField control={form.control} id="new-status-completes" />

            <div className={cn('flex', 'flex-col', 'gap-1')}>
                <p
                    className={cn(
                        'font-medium',
                        'text-muted-foreground',
                        'text-xs',
                    )}
                >
                    {__('Reachable from')}
                </p>
                {allStatuses.length === 0 ? (
                    <p className={cn('text-muted-foreground', 'text-xs')}>
                        {__(
                            'Toggle "From todo" — there are no other statuses to pick from yet.',
                        )}
                    </p>
                ) : (
                    <Controller
                        control={form.control}
                        name="after_statuses"
                        render={({ field }) => (
                            <StatusChips
                                selected={field.value}
                                statuses={allStatuses}
                                onToggle={(afterId) =>
                                    field.onChange(
                                        toggleTaskStatusId(
                                            field.value,
                                            afterId,
                                        ),
                                    )
                                }
                            />
                        )}
                    />
                )}
            </div>

            {wouldBeUnreachable && (
                <p
                    className={cn('text-destructive', 'text-sm')}
                    data-slot="new-status-unreachable-hint"
                >
                    {__(
                        'This status would be unreachable. Either allow it from todo or pick at least one preceding status.',
                    )}
                </p>
            )}
            {error && (
                <p className={cn('text-destructive', 'text-sm')}>{error}</p>
            )}
        </Form>
    );
}

interface IDeleteStatusButtonProps {
    allStatuses: Status[];
    api: IStatusesApi;
    onDeleted: () => void;
    status: Status;
}

function DeleteStatusButton({
    allStatuses,
    api,
    onDeleted,
    status,
}: IDeleteStatusButtonProps) {
    const { __, __n } = useI18N();
    const { getLogger } = useLogger();

    const [open, setOpen] = useState(false);
    const [taskCount, setTaskCount] = useState<{
        complete: boolean;
        count: number;
    } | null>(null);
    const [countError, setCountError] = useState(false);
    const [deleting, setDeleting] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const referencingCount = allStatuses.filter(
        (s) => s.id !== status.id && s.after_statuses.includes(status.id),
    ).length;

    const beginDelete = async () => {
        setOpen(true);
        setTaskCount(null);
        setCountError(false);
        setError(null);
        if (!api.countTasks) {
            return;
        }
        try {
            setTaskCount(await api.countTasks(status.id));
        } catch (err) {
            getLogger(
                '@busypeople/app/pages/workspace/projects/statuses-card:DeleteStatusButton.beginDelete',
            ).debug('failed to count tasks of status', {
                ...api.owner,
                error: describeError(err),
                statusId: status.id,
            });
            setCountError(true);
        }
    };

    const confirm = async () => {
        setDeleting(true);
        setError(null);
        try {
            await api.remove(status.id);
            getLogger(
                '@busypeople/app/pages/workspace/projects/statuses-card:DeleteStatusButton.confirm',
            ).debug('status deleted', {
                ...api.owner,
                statusId: status.id,
            });
            setOpen(false);
            onDeleted();
        } catch (err) {
            getLogger(
                '@busypeople/app/pages/workspace/projects/statuses-card:DeleteStatusButton.confirm',
            ).debug('failed to delete status', {
                ...api.owner,
                conflict: isConflictError(err),
                error: describeError(err),
                statusId: status.id,
            });
            if (isConflictError(err)) {
                setError(
                    api.countTasks
                        ? __(
                              'This status is still in use; reassign tasks or referencing statuses before deleting.',
                          )
                        : __(
                              'This status is still in use, by a task of a project of the group or by another status: move those tasks or change those statuses before deleting it.',
                          ),
                );
            } else {
                setError(__('Failed to delete status.'));
            }
        } finally {
            setDeleting(false);
        }
    };

    return (
        <>
            <Button
                aria-label={__('Delete status')}
                size="icon-sm"
                type="button"
                variant="destructive"
                onClick={beginDelete}
            >
                <Trash2 className={cn('size-4')} />
            </Button>
            <AlertDialog open={open} onOpenChange={setOpen}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>
                            {
                                // @gettext: %s is the status name
                                __('Delete "%s"?', status.name)
                            }
                        </AlertDialogTitle>
                        <AlertDialogDescription>
                            {!api.countTasks
                                ? __n(
                                      '%1$d status references it',
                                      '%1$d statuses reference it',
                                      referencingCount,
                                      referencingCount,
                                  )
                                : countError
                                  ? __('Failed to load task count.')
                                  : taskCount === null
                                    ? __('Counting affected tasks…')
                                    : `${
                                          taskCount.complete
                                              ? __n(
                                                    '%1$d task uses this status',
                                                    '%1$d tasks use this status',
                                                    taskCount.count,
                                                    taskCount.count,
                                                )
                                              : // @gettext: %s is a count followed by '+'
                                                __(
                                                    '%s+ tasks use this status',
                                                    String(taskCount.count),
                                                )
                                      } · ${__n(
                                          '%1$d status references it',
                                          '%1$d statuses reference it',
                                          referencingCount,
                                          referencingCount,
                                      )}`}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    {error && (
                        <p className={cn('text-destructive', 'text-sm')}>
                            {error}
                        </p>
                    )}
                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={deleting}>
                            {__('Cancel')}
                        </AlertDialogCancel>
                        <AlertDialogAction
                            className={cn(
                                'bg-destructive',
                                'text-white',
                                'hover:bg-destructive/90',
                            )}
                            disabled={deleting}
                            onClick={(e) => {
                                e.preventDefault();
                                confirm();
                            }}
                        >
                            {deleting ? __('Deleting…') : __('Delete')}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </>
    );
}
