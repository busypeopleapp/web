import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import type { Control } from 'react-hook-form';

import {
    BOARD_NAME_MAX_LENGTH,
    boardFormSchema,
    boardPatchInput,
    boardPostInput,
    formValuesOf,
} from '@busypeople/app/pages/workspace/projects/boards/form-schema';
import type { BoardFormValues } from '@busypeople/app/pages/workspace/projects/boards/form-schema';
import type { Board } from '@busypeople/app/pages/workspace/projects/boards/permissions';
import { StatusOrder } from '@busypeople/app/pages/workspace/projects/boards/status-order';
import { orderStatuses } from '@busypeople/app/pages/workspace/projects/kanban/rules';
import { useProjectLabels } from '@busypeople/app/pages/workspace/projects/labels/context';
import { useProjectMilestones } from '@busypeople/app/pages/workspace/projects/milestones/context';
import { MilestoneChecklist } from '@busypeople/app/pages/workspace/projects/milestones/select';
import { useProjectSprints } from '@busypeople/app/pages/workspace/projects/sprints/context';
import { SprintFilterPicker } from '@busypeople/app/pages/workspace/projects/sprints/select';
import { describeError } from '@busypeople/lib/error/describe';
import { isForbiddenError } from '@busypeople/lib/error/service.error';
import { setServiceErrors } from '@busypeople/lib/form/set-service-errors';
import { labelFilterServerError } from '@busypeople/lib/labels/server-error';
import { Button } from '@busypeople/ui/components/button';
import { FieldGroup } from '@busypeople/ui/components/field';
import {
    Form,
    FormField,
    FormRootError,
    FormSubmit,
} from '@busypeople/ui/components/form';
import { Input } from '@busypeople/ui/components/input';
import { LabelFilter } from '@busypeople/ui/components/label-filter';
import {
    Sheet,
    SheetContent,
    SheetDescription,
    SheetFooter,
    SheetHeader,
    SheetTitle,
} from '@busypeople/ui/components/sheet';
import { Switch } from '@busypeople/ui/components/switch';
import { User } from '@busypeople/ui/components/user';
import { WorkspaceUserPicker } from '@busypeople/ui/components/workspace-user-picker';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQuery from '@busypeople/ui/hooks/api/use-query';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import { cn } from '@busypeople/ui/lib/utils';

import { zodResolver } from '@hookform/resolvers/zod';
import { Trash2, X } from 'lucide-react';

interface IBoardFormSheetProps {
    /** The board to edit; omitted to create one. */
    board?: Board;
    /**
     * The user may change the board's name, columns and filters, and delete
     * it. Always true when creating.
     */
    canEdit: boolean;
    /** The user may share or unshare the board (admins). */
    canShare: boolean;
    onDeleted?: () => void;
    onOpenChange: (open: boolean) => void;
    /** Called with the board as the server returns it after a save. */
    onSaved: (board: Board) => void;
    open: boolean;
    projectId: string;
    workspaceId: string;
}

interface IBoardSwitchProps {
    control: Control<BoardFormValues>;
    description: string;
    disabled: boolean;
    label: string;
    name: 'includeArchived' | 'includeCompleted' | 'includeTodo' | 'shared';
}

/**
 * A switch of the board form. The switch itself is disabled, not the field:
 * a disabled field would be dropped from the submitted values.
 */
const BoardSwitch = ({
    control,
    description,
    disabled,
    label,
    name,
}: IBoardSwitchProps) => (
    <FormField
        control={control}
        description={description}
        label={label}
        name={name}
        orientation="horizontal"
    >
        {({ field, id, invalid }) => (
            <Switch
                aria-invalid={invalid}
                checked={field.value}
                disabled={disabled}
                id={id}
                name={field.name}
                onBlur={field.onBlur}
                onCheckedChange={field.onChange}
            />
        )}
    </FormField>
);

/**
 * Side panel to create a board, or edit or delete one.
 *
 * Fields the user may not change are disabled: an admin editing a board
 * that still has an owner can only share or unshare it, and the shared
 * switch is only shown to admins. An edit only sends the changed fields.
 */
export const BoardFormSheet = ({
    board,
    canEdit,
    canShare,
    onDeleted,
    onOpenChange,
    onSaved,
    open,
    projectId,
    workspaceId,
}: IBoardFormSheetProps) => {
    const { __, __p } = useI18N();
    const { projects: projectsApi, workspaces: workspacesApi } = useAPI();
    const { getLogger } = useLogger();

    const form = useForm<BoardFormValues>({
        defaultValues: formValuesOf(board),
        resolver: zodResolver(boardFormSchema),
    });
    const [deleting, setDeleting] = useState(false);

    // Start from the board's current values each time the panel opens.
    useEffect(() => {
        if (open) {
            form.reset(formValuesOf(board));
        }
    }, [open, board, form]);

    const { data: statusesData, error: statusesError } = useAPIQuery(
        () =>
            open
                ? projectsApi.projectsIdTaskStatusesGet(workspaceId, projectId)
                : Promise.resolve({ data: null }),
        [open, projectsApi, workspaceId, projectId],
        '@busypeople/app/pages/workspace/projects/boards/form-sheet:statuses',
    );
    const statuses = statusesData ? orderStatuses(statusesData.list) : [];

    const { enabled: milestonesEnabled, milestones } = useProjectMilestones();
    const { enabled: sprintsEnabled } = useProjectSprints();
    const { categories: labelCategories } = useProjectLabels();
    // Kept while the board filters on labels, so the filter can be cleared.
    const showLabels = labelCategories.length > 0 || !!board?.labels;

    const onSubmit = async (values: BoardFormValues) => {
        const logger = getLogger(
            '@busypeople/app/pages/workspace/projects/boards/form-sheet:onSubmit',
        );
        try {
            if (board) {
                const input = boardPatchInput(board, values);
                if (input) {
                    const res = await projectsApi.projectsIdBoardsBoardIdPatch(
                        workspaceId,
                        projectId,
                        board.id,
                        input,
                    );
                    logger.debug('board updated', {
                        boardId: board.id,
                        projectId,
                    });
                    onSaved(res.data);
                }
            } else {
                const res = await projectsApi.projectsIdBoardsPost(
                    workspaceId,
                    projectId,
                    boardPostInput(values),
                );
                logger.debug('board created', {
                    boardId: res.data.id,
                    projectId,
                });
                onSaved(res.data);
            }
            onOpenChange(false);
        } catch (err) {
            logger.debug('failed to save board', {
                boardId: board?.id,
                error: describeError(err),
                projectId,
            });
            const labelError = labelFilterServerError(err);
            if (isForbiddenError(err)) {
                form.setError('root', {
                    message: __('You are not allowed to change this board.'),
                });
            } else if (labelError) {
                // An unknown name, or a filter it can't read: on the field.
                form.setError('labels', { message: labelError.message });
            } else if (!setServiceErrors(form, err)) {
                // Not a service error (network…): say it on the form.
                form.setError('root', {
                    message: __('Failed to save board.'),
                });
            }
        }
    };

    const remove = async () => {
        if (!board) return;
        const logger = getLogger(
            '@busypeople/app/pages/workspace/projects/boards/form-sheet:remove',
        );
        form.clearErrors('root');
        setDeleting(true);
        try {
            await projectsApi.projectsIdBoardsBoardIdDelete(
                workspaceId,
                projectId,
                board.id,
            );
            logger.debug('board deleted', {
                boardId: board.id,
                projectId,
            });
            onOpenChange(false);
            onDeleted?.();
        } catch (err) {
            logger.debug('failed to delete board', {
                boardId: board.id,
                error: describeError(err),
                projectId,
            });
            form.setError('root', {
                message: isForbiddenError(err)
                    ? __('You are not allowed to delete this board.')
                    : __('Failed to delete board.'),
            });
        } finally {
            setDeleting(false);
        }
    };

    const busy = form.formState.isSubmitting || deleting;
    const fieldsDisabled = !canEdit || busy;

    return (
        <Sheet open={open} onOpenChange={onOpenChange}>
            <SheetContent className={cn('overflow-y-auto', 'sm:max-w-md')}>
                <SheetHeader>
                    <SheetTitle>
                        {board ? __('Edit board') : __('New board')}
                    </SheetTitle>
                    <SheetDescription>
                        {board && !canEdit
                            ? __(
                                  'Only the owner of this board can change it. As an admin, you can share or unshare it.',
                              )
                            : __(
                                  'A board shows the project tasks with its own columns and filters. Task order is the same on every board.',
                              )}
                    </SheetDescription>
                </SheetHeader>

                <Form
                    className={cn('flex', 'flex-1', 'flex-col', 'gap-4')}
                    form={form}
                    onSubmit={onSubmit}
                >
                    <FieldGroup className={cn('px-4')}>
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
                                    disabled={fieldsDisabled}
                                    id={id}
                                    maxLength={BOARD_NAME_MAX_LENGTH}
                                    required={required}
                                />
                            )}
                        </FormField>

                        {canShare && (
                            <BoardSwitch
                                control={form.control}
                                description={__(
                                    'Every project member sees a shared board in their list.',
                                )}
                                disabled={busy}
                                label={__('Shared')}
                                name="shared"
                            />
                        )}

                        <FormField
                            control={form.control}
                            description={__(
                                'Statuses shown as columns, between Todo and Completed. Drag them to change their order. None checked shows every status.',
                            )}
                            label={__('Columns')}
                            name="statuses"
                        >
                            {({ field }) =>
                                statusesError ? (
                                    <p
                                        className={cn(
                                            'text-destructive',
                                            'text-sm',
                                        )}
                                    >
                                        {__('Failed to load task statuses.')}
                                    </p>
                                ) : (
                                    <StatusOrder
                                        disabled={fieldsDisabled}
                                        statuses={statuses}
                                        value={field.value}
                                        onChange={field.onChange}
                                    />
                                )
                            }
                        </FormField>

                        <FormField
                            control={form.control}
                            description={__(
                                'Only show tasks assigned to one of these members. Empty shows every task.',
                            )}
                            label={__('Assignees')}
                            name="assignees"
                        >
                            {({ field }) => (
                                <>
                                    <WorkspaceUserPicker
                                        disabled={fieldsDisabled}
                                        exclude={field.value}
                                        kind="person"
                                        placeholder={__(
                                            'Search project members…',
                                        )}
                                        project={projectId}
                                        onPicked={(m) => {
                                            if (
                                                !field.value.includes(m.user_id)
                                            ) {
                                                field.onChange([
                                                    ...field.value,
                                                    m.user_id,
                                                ]);
                                            }
                                        }}
                                    />
                                    {field.value.length > 0 && (
                                        <div
                                            className={cn(
                                                'flex',
                                                'flex-wrap',
                                                'gap-2',
                                            )}
                                        >
                                            {field.value.map((userId) => (
                                                <span
                                                    className={cn(
                                                        'bg-muted',
                                                        'flex',
                                                        'gap-1',
                                                        'items-center',
                                                        'pl-2',
                                                        'pr-1',
                                                        'py-1',
                                                        'rounded-full',
                                                        'text-xs',
                                                    )}
                                                    key={userId}
                                                >
                                                    <User
                                                        api={workspacesApi}
                                                        id={userId}
                                                        workspaceId={
                                                            workspaceId
                                                        }
                                                    />
                                                    <button
                                                        aria-label={__(
                                                            'Remove assignee',
                                                        )}
                                                        className={cn(
                                                            'disabled:opacity-50',
                                                            'hover:bg-muted-foreground/20',
                                                            'p-0.5',
                                                            'rounded-full',
                                                        )}
                                                        disabled={
                                                            fieldsDisabled
                                                        }
                                                        type="button"
                                                        onClick={() =>
                                                            field.onChange(
                                                                field.value.filter(
                                                                    (x) =>
                                                                        x !==
                                                                        userId,
                                                                ),
                                                            )
                                                        }
                                                    >
                                                        <X
                                                            className={cn(
                                                                'size-3',
                                                            )}
                                                        />
                                                    </button>
                                                </span>
                                            ))}
                                        </div>
                                    )}
                                </>
                            )}
                        </FormField>

                        {milestonesEnabled && milestones.length > 0 && (
                            <FormField
                                control={form.control}
                                description={__(
                                    'Only show tasks of one of these milestones. None checked shows every task.',
                                )}
                                label={__('Milestones')}
                                name="milestones"
                            >
                                {({ field }) => (
                                    <MilestoneChecklist
                                        disabled={fieldsDisabled}
                                        idPrefix="board-milestone"
                                        milestones={milestones}
                                        value={field.value}
                                        onChange={field.onChange}
                                    />
                                )}
                            </FormField>
                        )}

                        {showLabels && (
                            <FormField
                                control={form.control}
                                description={__(
                                    'Only show tasks matching this label filter. Without one, every task is shown.',
                                )}
                                label={__p('labels', 'Labels')}
                                name="labels"
                            >
                                {({ field }) =>
                                    fieldsDisabled ? (
                                        <p
                                            className={cn(
                                                'font-mono',
                                                'text-sm',
                                            )}
                                        >
                                            {field.value || __('No filter')}
                                        </p>
                                    ) : (
                                        <LabelFilter
                                            categories={labelCategories}
                                            value={field.value}
                                            onChange={field.onChange}
                                        />
                                    )
                                }
                            </FormField>
                        )}

                        {sprintsEnabled && (
                            <FormField
                                control={form.control}
                                description={__(
                                    'The current sprint moves to the next sprint at each close; specific sprints stay fixed.',
                                )}
                                label={__('Sprints')}
                                name="sprints"
                            >
                                {({ field }) => (
                                    <SprintFilterPicker
                                        disabled={fieldsDisabled}
                                        idPrefix="board-sprint"
                                        value={{ sprints: field.value }}
                                        onChange={(next) =>
                                            field.onChange(next.sprints)
                                        }
                                    />
                                )}
                            </FormField>
                        )}

                        <BoardSwitch
                            control={form.control}
                            description={__(
                                'Show tasks without a status in a first column.',
                            )}
                            disabled={fieldsDisabled}
                            label={__('Todo column')}
                            name="includeTodo"
                        />

                        <BoardSwitch
                            control={form.control}
                            description={__(
                                'Show completed tasks in a last column.',
                            )}
                            disabled={fieldsDisabled}
                            label={__('Completed column')}
                            name="includeCompleted"
                        />

                        <BoardSwitch
                            control={form.control}
                            description={__('Also show archived tasks.')}
                            disabled={fieldsDisabled}
                            label={__('Include archived')}
                            name="includeArchived"
                        />
                    </FieldGroup>

                    <SheetFooter>
                        <FormRootError />
                        <FormSubmit disabled={deleting}>
                            {board ? __('Save') : __('Create board')}
                        </FormSubmit>
                        {board && canEdit && (
                            <Button
                                confirmOnClick={{
                                    message: __(
                                        'The board is deleted for everyone. Its tasks are kept.',
                                    ),
                                    title: __('Delete this board?'),
                                }}
                                disabled={busy}
                                type="button"
                                variant="destructive"
                                onClick={() => void remove()}
                            >
                                <Trash2 />
                                {__('Delete board')}
                            </Button>
                        )}
                    </SheetFooter>
                </Form>
            </SheetContent>
        </Sheet>
    );
};
