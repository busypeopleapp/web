import { useEffect, useMemo } from 'react';
import { useForm, useWatch } from 'react-hook-form';

import {
    isProjectWidget,
    type IWidgetFilter,
    TASK_COLUMNS,
    WIDGET_KINDS,
    type WidgetKind,
    widgetConfig,
    widgetSettings,
} from '@busypeople/lib/documents/widgets';
import { labelNamesById } from '@busypeople/lib/labels/items';
import { projectsByName } from '@busypeople/lib/projects/groups';
import { Checkbox } from '@busypeople/ui/components/checkbox';
import {
    Dialog,
    DialogContent,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@busypeople/ui/components/dialog';
import {
    Form,
    FormField,
    FormInput,
    FormRootError,
    FormSelect,
    FormSubmit,
    FormSwitch,
} from '@busypeople/ui/components/form';
import { TaskPicker } from '@busypeople/ui/components/task-picker';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQuery from '@busypeople/ui/hooks/api/use-query';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useReference from '@busypeople/ui/hooks/references/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import {
    type IWidgetAttributes,
    widgetFormSchema,
    type WidgetFormValues,
} from '@busypeople/ui/lib/rich-text-widget-form';
import { cn } from '@busypeople/ui/lib/utils';

import { zodResolver } from '@hookform/resolvers/zod';

interface IWidgetDialogProps {
    /** The widget changed; none: one inserted. */
    initial?: IWidgetAttributes | null;
    onOpenChange: (open: boolean) => void;
    onSave: (attrs: IWidgetAttributes) => void;
    open: boolean;
}

/**
 * A widget's kind, what it shows (one of the user's projects, or a task by
 * its number) and its settings: to insert one, or change it.
 */
export function WidgetDialog({
    initial,
    onOpenChange,
    onSave,
    open,
}: IWidgetDialogProps) {
    const { __, __p, locale } = useI18N();
    const { projects: api } = useAPI();
    const { workspace } = useWorkspace();
    const workspaceId = workspace?.id ?? '';
    const schema = useMemo(() => widgetFormSchema(), []);
    const form = useForm<WidgetFormValues>({
        resolver: zodResolver(schema),
    });
    const { reset } = form;
    const kind = useWatch({ control: form.control, name: 'kind' });
    const taskId = useWatch({ control: form.control, name: 'task' });
    // A task widget's project: to read its labels.
    const taskReference = useReference('task', taskId ?? '');
    const { data: projects } = useAPIQuery(
        () =>
            open
                ? api.projectsMyGet(workspaceId)
                : Promise.resolve({ data: null }),
        [api, open, workspaceId],
        '@busypeople/ui/components/ui/rich-text-editor-widget-dialog',
    );

    // Opened: the widget's values, or a project card's.
    const initialKey = JSON.stringify(initial ?? null);
    useEffect(() => {
        if (!open) return;
        const kindNow = initial?.kind ?? 'project.card';
        reset({
            ...widgetSettings(initial?.config),
            kind: kindNow,
            project: initial && isProjectWidget(kindNow) ? initial.target : '',
            task: initial && !isProjectWidget(kindNow) ? initial.target : '',
        });
        // The values as a key: a new object on each render.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [/* effect dep */ initialKey, open, reset]);

    const save = async (values: WidgetFormValues) => {
        const target = isProjectWidget(values.kind)
            ? values.project
            : values.task;
        // Saved before labels with a tag filter: its names, to convert it.
        const previous = (initial?.config?.filter ?? {}) as IWidgetFilter;
        const project = isProjectWidget(values.kind)
            ? values.project
            : taskReference?.project;
        let tagNames: ReturnType<typeof labelNamesById> | undefined;
        if (previous.tag?.length && !previous.labels && project) {
            try {
                const labels = await api.projectsIdLabelsGet(
                    workspaceId,
                    project,
                );
                tagNames = labelNamesById(
                    labels.data.list.map((c) => ({
                        ...c,
                        values: c.values ?? [],
                    })),
                );
            } catch {
                // Kept as it is: converted on a later edit.
            }
        }
        onSave({
            config: widgetConfig(
                values.kind,
                values,
                initial?.config,
                tagNames,
            ),
            kind: values.kind,
            target,
        });
        onOpenChange(false);
    };

    const kindLabels: Record<WidgetKind, string> = {
        'project.card': __p('widget-kind', 'Project card'),
        'project.progress': __p('widget-kind', 'Project progress'),
        'project.taskCounts': __p('widget-kind', 'Task counts'),
        'project.taskList': __p('widget-kind', 'Project tasks'),
        'task.card': __p('widget-kind', 'Task card'),
        'task.progress': __p('widget-kind', 'Subtask progress'),
        'task.taskList': __p('widget-kind', 'Subtasks'),
    };
    const columnLabels: Record<(typeof TASK_COLUMNS)[number], string> = {
        assignee: __p('widget-column', 'Assignee'),
        due: __p('widget-column', 'Due date'),
        labels: __p('widget-column', 'Labels'),
        milestone: __p('widget-column', 'Milestone and sprint'),
        status: __p('widget-column', 'Status'),
    };
    const isList = kind === 'project.taskList' || kind === 'task.taskList';

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent
                className={cn('max-h-[90vh]', 'overflow-y-auto', 'sm:max-w-md')}
                data-slot="rich-text-editor-widget-dialog"
            >
                <DialogHeader>
                    <DialogTitle>
                        {initial
                            ? __('Widget settings')
                            : __('Insert a widget')}
                    </DialogTitle>
                </DialogHeader>
                <Form
                    className={cn('flex', 'flex-col', 'gap-4')}
                    form={form}
                    onSubmit={save}
                >
                    <FormRootError />
                    <FormSelect
                        control={form.control}
                        label={__p('widget', 'Shows')}
                        name="kind"
                        options={WIDGET_KINDS.map((value) => ({
                            label: kindLabels[value],
                            value,
                        }))}
                    />
                    {kind && isProjectWidget(kind) ? (
                        <FormSelect
                            control={form.control}
                            label={__('Project')}
                            name="project"
                            options={projectsByName(
                                projects?.list ?? [],
                                locale.luxonCode,
                            ).map((p) => ({
                                label: p.name,
                                value: p.id,
                            }))}
                            placeholder={__('Pick a project…')}
                            required
                        />
                    ) : (
                        <FormField
                            control={form.control}
                            label={__p('widget', 'Task')}
                            name="task"
                            required
                        >
                            {({ field, id, invalid }) => (
                                <TaskPicker
                                    id={id}
                                    invalid={invalid}
                                    value={field.value || null}
                                    onChange={(taskId) =>
                                        field.onChange(taskId ?? '')
                                    }
                                />
                            )}
                        </FormField>
                    )}
                    {kind === 'project.progress' && (
                        <FormSelect
                            control={form.control}
                            label={__p('widget', 'Count')}
                            name="by"
                            options={[
                                {
                                    label: __p('widget-by', 'Tasks'),
                                    value: 'tasks',
                                },
                                {
                                    label: __p('widget-by', 'Milestones'),
                                    value: 'milestones',
                                },
                            ]}
                        />
                    )}
                    {kind === 'project.taskCounts' && (
                        <FormSelect
                            control={form.control}
                            label={__p('widget', 'Group by')}
                            name="groupBy"
                            options={[
                                { label: columnLabels.status, value: 'status' },
                                {
                                    label: columnLabels.assignee,
                                    value: 'assignee',
                                },
                                {
                                    label: columnLabels.milestone,
                                    value: 'milestone',
                                },
                            ]}
                        />
                    )}
                    {(isList || kind === 'project.taskCounts') && (
                        <FormSelect
                            control={form.control}
                            label={__p('widget', 'Completed tasks')}
                            name="completed"
                            options={[
                                {
                                    label: __p('widget-completed', 'Hidden'),
                                    value: 'hide',
                                },
                                {
                                    label: __p('widget-completed', 'Shown'),
                                    value: 'show',
                                },
                                {
                                    label: __p('widget-completed', 'Only them'),
                                    value: 'only',
                                },
                            ]}
                        />
                    )}
                    {isList && (
                        <>
                            <FormSelect
                                control={form.control}
                                label={__p('widget', 'Order')}
                                name="order"
                                options={[
                                    {
                                        label: __p('widget-order', 'Manual'),
                                        value: 'position',
                                    },
                                    {
                                        label: __p('widget-order', 'Created'),
                                        value: 'created',
                                    },
                                    {
                                        label: __p('widget-order', 'Name'),
                                        value: 'name',
                                    },
                                    {
                                        label: __p('widget-order', 'Assignee'),
                                        value: 'assignee',
                                    },
                                    {
                                        label: __p('widget-order', 'Due date'),
                                        value: 'due_date',
                                    },
                                    {
                                        label: __p('widget-order', 'Done'),
                                        value: 'done_at',
                                    },
                                ]}
                            />
                            <FormSwitch
                                control={form.control}
                                label={__('Reverse order')}
                                name="orderDesc"
                            />
                            <FormInput
                                control={form.control}
                                label={__('How many tasks')}
                                name="limit"
                                required
                                type="number"
                            />
                            <FormField
                                control={form.control}
                                label={__('Columns')}
                                name="columns"
                            >
                                {({ field }) => (
                                    <div
                                        className={cn(
                                            'flex',
                                            'flex-wrap',
                                            'gap-3',
                                        )}
                                    >
                                        {TASK_COLUMNS.map((column) => (
                                            <label
                                                className={cn(
                                                    'flex',
                                                    'gap-1.5',
                                                    'items-center',
                                                    'text-sm',
                                                )}
                                                key={column}
                                            >
                                                <Checkbox
                                                    checked={field.value?.includes(
                                                        column,
                                                    )}
                                                    onCheckedChange={(
                                                        checked,
                                                    ) =>
                                                        field.onChange(
                                                            checked
                                                                ? [
                                                                      ...(field.value ??
                                                                          []),
                                                                      column,
                                                                  ]
                                                                : (
                                                                      field.value ??
                                                                      []
                                                                  ).filter(
                                                                      (c) =>
                                                                          c !==
                                                                          column,
                                                                  ),
                                                        )
                                                    }
                                                />
                                                {columnLabels[column]}
                                            </label>
                                        ))}
                                    </div>
                                )}
                            </FormField>
                        </>
                    )}
                    <DialogFooter>
                        <FormSubmit>
                            {initial
                                ? __('Save')
                                : __p('widget-dialog', 'Insert')}
                        </FormSubmit>
                    </DialogFooter>
                </Form>
            </DialogContent>
        </Dialog>
    );
}
