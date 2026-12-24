import React, { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';

import { completingIds } from '@busypeople/app/pages/workspace/projects/kanban/rules';
import { useProjectLabelCounts } from '@busypeople/app/pages/workspace/projects/labels/use-counts';
import { useProjectMilestones } from '@busypeople/app/pages/workspace/projects/milestones/context';
import { useCurrentProject } from '@busypeople/app/pages/workspace/projects/project-context';
import { useProjectSprints } from '@busypeople/app/pages/workspace/projects/sprints/context';
import { isSprintFilterValue } from '@busypeople/app/pages/workspace/projects/sprints/rules';
import {
    createBatcher,
    LIVE_BATCH_MS,
    LIVE_READS_MAX,
    useTaskCommentEvents,
    useTaskEvents,
} from '@busypeople/app/pages/workspace/projects/task-events';
import ProjectTasksListBulkSheet from '@busypeople/app/pages/workspace/projects/tasks/list/bulk-sheet';
import ProjectTasksListCard from '@busypeople/app/pages/workspace/projects/tasks/list/card';
import {
    loadUnfolded,
    saveUnfolded,
} from '@busypeople/app/pages/workspace/projects/tasks/list/fold-state';
import ProjectTasksListHeader from '@busypeople/app/pages/workspace/projects/tasks/list/header';
import ProjectTasksListPhoneToolbar from '@busypeople/app/pages/workspace/projects/tasks/list/phone-toolbar';
import ProjectTasksListRow, {
    type IRowDrag,
} from '@busypeople/app/pages/workspace/projects/tasks/list/row';
import type {
    ColumnKey,
    ColumnVisibility,
    DueFilter,
    Member,
    RowDrop,
    SortKey,
    Status,
    SubTaskState,
    Task,
} from '@busypeople/app/pages/workspace/projects/tasks/list/shared';
import {
    collectAllVisibleIds,
    collectVisibleDescendants,
    DEFAULT_COLUMN_ORDER,
    foldKeyAction,
    DEFAULT_COLUMN_VISIBILITY,
    dueFilterToQuery,
    PAGE_SIZE,
    parseDoneMode,
    parseDueFilter,
    serializeDoneMode,
    type DoneMode,
    rowDrop,
    serializeDueFilter,
    SUB_TASKS_MAX,
} from '@busypeople/app/pages/workspace/projects/tasks/list/shared';
import ProjectTasksListTableHeader from '@busypeople/app/pages/workspace/projects/tasks/list/table-header';
import { useAskCompleteParent } from '@busypeople/app/pages/workspace/projects/tasks/use-ask-complete-parent';
import { useMoveTask } from '@busypeople/app/pages/workspace/projects/tasks/use-move-task';
import { useOfferCompleteParent } from '@busypeople/app/pages/workspace/projects/tasks/use-offer-complete-parent';
import { useProjectRole } from '@busypeople/app/pages/workspace/projects/use-project-admin';
import { describeError } from '@busypeople/lib/error/describe';
import { isNotFoundError } from '@busypeople/lib/error/service.error';
import { addLabelFilterTerm } from '@busypeople/lib/labels/filter';
import { labelFilterServerError } from '@busypeople/lib/labels/server-error';
import type { IItemLabel } from '@busypeople/lib/labels/types';
import { listProjectTasks } from '@busypeople/lib/projects/list-tasks';
import { openSubTaskCount } from '@busypeople/lib/projects/sub-tasks';
import {
    parseUrlEnum,
    parseUrlEnumList,
    parseUrlFlag,
    parseUrlList,
    parseUrlOrderedKeys,
    parseUrlTriBool,
    serializeUrlFlag,
    serializeUrlList,
    serializeUrlOrderedKeys,
    serializeUrlTriBool,
} from '@busypeople/lib/url/params';
import type { ProjectsPatchTasksBatchInput } from '@busypeople/server/client/api';
import {
    ProjectsIdTasksGetOrderEnum,
    ProjectsIdTasksGetSubTasksEnum,
} from '@busypeople/server/client/api';
import {
    Alert,
    AlertDescription,
    AlertTitle,
} from '@busypeople/ui/components/alert';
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
import { LabelFacets } from '@busypeople/ui/components/label-facets';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQuery from '@busypeople/ui/hooks/api/use-query';
import useAPIQueryPaginated from '@busypeople/ui/hooks/api/use-query-paginated';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useLeavesWarning from '@busypeople/ui/hooks/projects/use-leaves-warning';
import { canEditProjectTasks } from '@busypeople/ui/hooks/projects/use-role';
import useMissedChanges from '@busypeople/ui/hooks/realtime/use-missed-changes';
import { useMediaQuery } from '@busypeople/ui/hooks/use-media-query';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

import { toast } from 'sonner';

// Sorts the table can use, from the URL. `position` is left out: it is the
// manual order inside one kanban column (or one parent), not a table sort.
const ORDER_KEYS = Object.values(ProjectsIdTasksGetOrderEnum).filter(
    (key) => key !== ProjectsIdTasksGetOrderEnum.Position,
) as SortKey[];

/** Server-side cap on `projectsIdTasksBatchPatch`. Selected ids beyond this
 *  count are split into parallel batches. */
const BULK_BATCH_SIZE = 50;
// Tasks closed at once by a bulk close (one request each).
const BULK_CLOSE_PARALLEL = 5;
/** Below this width the tasks are cards, not a table (phones). */
const CARDS_QUERY = '(max-width: 767px)';

const COLUMN_KEYS: ColumnKey[] = [
    'subtasks',
    'assignee',
    'status',
    'created',
    'due',
    'done',
];

function parseHiddenColumns(value: string | null): ColumnVisibility {
    const next: ColumnVisibility = { ...DEFAULT_COLUMN_VISIBILITY };
    for (const k of parseUrlEnumList<ColumnKey>(value, COLUMN_KEYS)) {
        next[k] = false;
    }
    return next;
}

function serializeHiddenColumns(value: ColumnVisibility): string | undefined {
    return serializeUrlList(COLUMN_KEYS.filter((k) => !value[k]));
}

const ProjectTasksList = () => {
    const { __, locale } = useI18N();
    const { projectId: id, statusesRound } = useCurrentProject();
    const { projects: projectsApi, workspaces: workspacesApi } = useAPI();
    const { workspace } = useWorkspace();
    const { getLogger } = useLogger();
    const [searchParams, setSearchParams] = useSearchParams();
    const offerCompleteParent = useOfferCompleteParent();
    const {
        ask: askCompleteParent,
        askMany: askCompleteParents,
        dialog: completeParentDialog,
    } = useAskCompleteParent();

    /** Snapshot of the URL params on first render. Subsequent URL writes are
     *  driven by state so we don't keep re-reading them. */
    const initialParams = useMemo(
        () => new URLSearchParams(searchParams),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [],
    );

    const [order, setOrder] = useState<SortKey>(() =>
        parseUrlEnum<SortKey>(
            initialParams.get('order'),
            ORDER_KEYS,
            ProjectsIdTasksGetOrderEnum.Created,
        ),
    );
    const [orderDesc, setOrderDesc] = useState(() =>
        parseUrlFlag(initialParams.get('orderDesc')),
    );

    const [nameFilter, setNameFilter] = useState(
        initialParams.get('name') ?? '',
    );
    const [assigneeFilters, setAssigneeFilters] = useState<Member[]>([]);
    const [assignedFilter, setAssignedFilter] = useState<boolean | undefined>(
        () => parseUrlTriBool(initialParams.get('assigned')),
    );
    const [statusFilters, setStatusFilters] = useState<string[]>(() =>
        parseUrlList(initialParams.get('status')),
    );
    const [withStatusFilter, setWithStatusFilter] = useState<
        boolean | undefined
    >(() => parseUrlTriBool(initialParams.get('withStatus')));
    const [milestoneFilters, setMilestoneFilters] = useState<string[]>(() =>
        parseUrlList(initialParams.get('milestone')),
    );
    const [withMilestoneFilter, setWithMilestoneFilter] = useState<
        boolean | undefined
    >(() => parseUrlTriBool(initialParams.get('withMilestone')));
    // A label filter expression (`?labels=`).
    const [labelFilter, setLabelFilter] = useState(
        () => initialParams.get('labels') ?? '',
    );
    // The label facets beside the list (`?facets=1`).
    const [facetsOpen, setFacetsOpen] = useState(() =>
        parseUrlFlag(initialParams.get('facets')),
    );
    const [sprintFilters, setSprintFilters] = useState<string[]>(() =>
        parseUrlList(initialParams.get('sprint')).filter(isSprintFilterValue),
    );
    const [withSprintFilter, setWithSprintFilter] = useState<
        boolean | undefined
    >(() => parseUrlTriBool(initialParams.get('withSprint')));
    // Archived and completed tasks (closed ones included): hidden, shown
    // with the others, or alone.
    const [archivedMode, setArchivedMode] = useState<DoneMode>(() =>
        parseDoneMode(initialParams.get('archived')),
    );
    const [completedMode, setCompletedMode] = useState<DoneMode>(() =>
        parseDoneMode(initialParams.get('completed')),
    );
    const showArchived = archivedMode !== 'hide';
    const showCompleted = completedMode !== 'hide';
    // Tasks with (true) or without (false) subtasks.
    const [withSubTasksFilter, setWithSubTasksFilter] = useState<
        boolean | undefined
    >(() => parseUrlTriBool(initialParams.get('withSubTasks')));
    // Every parent unfolded (`?subtasks=1`).
    const [showSubTasks, setShowSubTasks] = useState(() =>
        parseUrlFlag(initialParams.get('subtasks')),
    );
    const [dueFilter, setDueFilter] = useState<DueFilter>(() =>
        parseDueFilter(initialParams.get('due')),
    );
    const dueQuery = useMemo(() => dueFilterToQuery(dueFilter), [dueFilter]);
    // A filter on: the list comes nested, each parent with its subtasks
    // that match, a parent listed for them alone shown as context.
    const filtering =
        !!nameFilter ||
        assigneeFilters.length > 0 ||
        assignedFilter !== undefined ||
        statusFilters.length > 0 ||
        withStatusFilter !== undefined ||
        !!labelFilter ||
        dueQuery.withDue !== undefined ||
        !!dueQuery.dueAfter ||
        !!dueQuery.dueBefore ||
        milestoneFilters.length > 0 ||
        withMilestoneFilter !== undefined ||
        sprintFilters.length > 0 ||
        withSprintFilter !== undefined;

    const [columnVisibility, setColumnVisibility] = useState<ColumnVisibility>(
        () => parseHiddenColumns(initialParams.get('hiddenCols')),
    );
    const [columnOrder, setColumnOrder] = useState<ColumnKey[]>(() =>
        parseUrlOrderedKeys<ColumnKey>(
            initialParams.get('colOrder'),
            DEFAULT_COLUMN_ORDER,
        ),
    );

    /** True once any URL-driven hydration (e.g. resolving assignee IDs to
     *  member objects) finished. URL sync is gated by this so that empty
     *  initial state doesn't immediately strip the params we just read. */
    const [hydrated, setHydrated] = useState(false);
    const initialAssigneeIds = useMemo(
        () => parseUrlList(initialParams.get('assignee')),
        [initialParams],
    );

    React.useEffect(() => {
        if (hydrated) return;
        if (initialAssigneeIds.length === 0 || !workspace) {
            if (initialAssigneeIds.length === 0) {
                setHydrated(true);
            }
            return;
        }
        let cancelled = false;
        workspacesApi
            .workspacesMembersBatchGet(workspace.id, initialAssigneeIds)
            .then((res) => {
                if (cancelled) return;
                setAssigneeFilters(res.data.list);
                setHydrated(true);
            })
            .catch((err: unknown) => {
                if (cancelled) return;
                getLogger(
                    '@busypeople/app/pages/workspace/projects/tasks/list:useEffect',
                ).warn(
                    'failed to load assignees from the url, assignee filter dropped',
                    {
                        assigneeIds: initialAssigneeIds,
                        error: describeError(err),
                    },
                );
                setHydrated(true);
            });
        return () => {
            cancelled = true;
        };
    }, [hydrated, initialAssigneeIds, workspace, workspacesApi, getLogger]);

    React.useEffect(() => {
        if (!hydrated) return;
        const next = new URLSearchParams();
        const set = (k: string, v: string | undefined) => {
            if (v !== undefined) next.set(k, v);
        };
        if (nameFilter) set('name', nameFilter);
        set(
            'assignee',
            serializeUrlList(assigneeFilters.map((m) => m.user_id)),
        );
        set('assigned', serializeUrlTriBool(assignedFilter));
        set('status', serializeUrlList(statusFilters));
        set('withStatus', serializeUrlTriBool(withStatusFilter));
        set('milestone', serializeUrlList(milestoneFilters));
        set('withMilestone', serializeUrlTriBool(withMilestoneFilter));
        if (labelFilter) set('labels', labelFilter);
        set('facets', serializeUrlFlag(facetsOpen));
        set('sprint', serializeUrlList(sprintFilters));
        set('withSprint', serializeUrlTriBool(withSprintFilter));
        set('archived', serializeDoneMode(archivedMode));
        set('completed', serializeDoneMode(completedMode));
        set('withSubTasks', serializeUrlTriBool(withSubTasksFilter));
        set('subtasks', serializeUrlFlag(showSubTasks));
        set('due', serializeDueFilter(dueFilter));
        if (order !== ProjectsIdTasksGetOrderEnum.Created)
            next.set('order', order);
        set('orderDesc', serializeUrlFlag(orderDesc));
        set(
            'colOrder',
            serializeUrlOrderedKeys(columnOrder, DEFAULT_COLUMN_ORDER),
        );
        set('hiddenCols', serializeHiddenColumns(columnVisibility));
        setSearchParams(next, { replace: true });
    }, [
        hydrated,
        nameFilter,
        assigneeFilters,
        assignedFilter,
        statusFilters,
        withStatusFilter,
        milestoneFilters,
        withMilestoneFilter,
        labelFilter,
        facetsOpen,
        sprintFilters,
        withSprintFilter,
        archivedMode,
        completedMode,
        withSubTasksFilter,
        showSubTasks,
        dueFilter,
        order,
        orderDesc,
        columnVisibility,
        columnOrder,
        setSearchParams,
    ]);

    const updateAssignedFilter = (next: boolean | undefined) => {
        setAssignedFilter(next);
        if (next === false) {
            setAssigneeFilters([]);
        }
    };
    const updateWithMilestoneFilter = (next: boolean | undefined) => {
        setWithMilestoneFilter(next);
        if (next === false) {
            setMilestoneFilters([]);
        }
    };
    const updateWithSprintFilter = (next: boolean | undefined) => {
        setWithSprintFilter(next);
        if (next === false) {
            setSprintFilters([]);
        }
    };
    const updateWithStatusFilter = (next: boolean | undefined) => {
        setWithStatusFilter(next);
        if (next === false) {
            setStatusFilters([]);
        }
    };

    // The parents unfolded one by one, kept per project on this browser.
    const [unfolded, setUnfolded] = useState<{
        ids: Set<string>;
        project: string | undefined;
    }>(() => ({ ids: new Set(loadUnfolded(id ?? '')), project: id }));
    // Another project: its own unfolded parents.
    if (unfolded.project !== id) {
        setUnfolded({ ids: new Set(loadUnfolded(id ?? '')), project: id });
    }
    // With every parent unfolded, those folded one by one (not kept).
    const [foldedInAll, setFoldedInAll] = useState<Set<string>>(new Set());
    // The parents whose done subtasks are shown, not folded into "3 done".
    const [doneShown, setDoneShown] = useState<Set<string>>(new Set());
    const [subStates, setSubStates] = useState<Map<string, SubTaskState>>(
        new Map(),
    );
    // Every parent unfolded, or a filter on: each parent open as it comes
    // (filtered, those with subtasks shown), those toggled since aside.
    const allMode = showSubTasks || filtering;
    const openAtFirst = React.useCallback(
        (taskId: string) => {
            if (showSubTasks) return true;
            // Filtered: open when some of its subtasks match, or once all
            // are asked for ("show them").
            const state = subStates.get(taskId);
            if (!state) return false;
            return (
                state.kind !== 'loaded' ||
                !state.partial ||
                state.tasks.length > 0
            );
        },
        [showSubTasks, subStates],
    );
    const isOpen = React.useCallback(
        (taskId: string) =>
            allMode
                ? openAtFirst(taskId) !== foldedInAll.has(taskId)
                : unfolded.ids.has(taskId),
        [allMode, openAtFirst, foldedInAll, unfolded],
    );

    const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
    const [refreshVersion, setRefreshVersion] = useState(0);
    const [bulkSaving, setBulkSaving] = useState(false);
    const [bulkError, setBulkError] = useState(false);

    /** Loads a parent's subtasks; `quiet`, read again in place (heard
     *  live), the rows shown kept meanwhile and on a failure. */
    const fetchSubTasks = React.useCallback(
        (taskId: string, quiet = false) => {
            if (!workspace || !id) {
                return;
            }
            if (!quiet) {
                setSubStates((prev) => {
                    const next = new Map(prev);
                    next.set(taskId, { kind: 'loading' });
                    return next;
                });
            }
            listProjectTasks(projectsApi, workspace.id, id, {
                archived: showArchived,
                // The done ones too: they fold into "3 done".
                completed: true,
                // Sub-tasks in their manual order.
                order: ProjectsIdTasksGetOrderEnum.Position,
                parentTask: taskId,
                range: `items=0-${SUB_TASKS_MAX - 1}`,
            })
                .then((res) => {
                    setSubStates((prev) => {
                        const next = new Map(prev);
                        next.set(taskId, {
                            kind: 'loaded',
                            tasks: res.data.list,
                        });
                        return next;
                    });
                })
                .catch((err: unknown) => {
                    getLogger(
                        '@busypeople/app/pages/workspace/projects/tasks/list:fetchSubTasks',
                    ).debug('failed to load sub-tasks', {
                        error: describeError(err),
                        projectId: id,
                        quiet,
                        taskId,
                    });
                    if (quiet) return;
                    setSubStates((prev) => {
                        const next = new Map(prev);
                        next.set(taskId, { kind: 'error' });
                        return next;
                    });
                });
        },
        [projectsApi, workspace, id, showArchived, getLogger],
    );

    /** Folds or unfolds a parent; one by one, it's kept on this browser. */
    /**
     * Shows all of a parent's subtasks, not only those matching the
     * filter: read in full, the parent unfolded (open as it comes once
     * read, so no longer toggled).
     */
    const showAllSubTasks = React.useCallback(
        (taskId: string) => {
            setFoldedInAll((prev) => {
                if (!prev.has(taskId)) return prev;
                const next = new Set(prev);
                next.delete(taskId);
                return next;
            });
            fetchSubTasks(taskId);
        },
        [fetchSubTasks],
    );
    const setFold = React.useCallback(
        (taskIds: string[], open: boolean) => {
            if (allMode) {
                // Unfolded with none of its subtasks matching: all of them
                // shown at once, rather than "4 other subtasks…" alone.
                const toShow = open
                    ? taskIds.filter((t) => {
                          const state = subStates.get(t);
                          return (
                              state?.kind === 'loaded' &&
                              !!state.partial &&
                              state.tasks.length === 0
                          );
                      })
                    : [];
                for (const t of toShow) showAllSubTasks(t);
                setFoldedInAll((prev) => {
                    const next = new Set(prev);
                    for (const t of taskIds) {
                        if (toShow.includes(t)) continue;
                        if (open === openAtFirst(t)) next.delete(t);
                        else next.add(t);
                    }
                    return next;
                });
                return;
            }
            const next = new Set(unfolded.ids);
            for (const t of taskIds) {
                // Last unfolded, last forgotten.
                next.delete(t);
                if (open) next.add(t);
            }
            saveUnfolded(id ?? '', next);
            setUnfolded({ ids: next, project: id });
        },
        [allMode, openAtFirst, subStates, showAllSubTasks, unfolded, id],
    );
    const toggleFold = React.useCallback(
        (task: Task) => setFold([task.id], !isOpen(task.id)),
        [setFold, isOpen],
    );
    const setTaskDoneShown = React.useCallback(
        (task: Task, shown: boolean) =>
            setDoneShown((prev) => {
                const next = new Set(prev);
                if (shown) next.add(task.id);
                else next.delete(task.id);
                return next;
            }),
        [],
    );
    const updateShowSubTasks = (next: boolean) => {
        setShowSubTasks(next);
        setFoldedInAll(new Set());
    };

    // Archived ones shown or not: the subtasks are asked for again.
    React.useEffect(() => {
        setSubStates(new Map());
    }, [/* effect dep */ showArchived]);
    const { enabled: milestonesEnabled, milestones } = useProjectMilestones();
    const { enabled: sprintsEnabled, reload: reloadSprints } =
        useProjectSprints();

    const { data: statusesData } = useAPIQuery(
        () =>
            projectsApi.projectsIdTaskStatusesGet(
                workspace?.id ?? '',
                id ?? '',
            ),
        [projectsApi, workspace, id, /* effect dep */ statusesRound],
        '@busypeople/app/pages/workspace/projects/tasks/list:statuses',
    );
    const statuses: Status[] = statusesData?.list ?? [];
    const statusById = new Map(statuses.map((s) => [s.id, s]));

    const {
        done,
        error,
        items: tasks,
        refresh,
        resetKey,
        sentinelRef,
    } = useAPIQueryPaginated(
        (range) =>
            listProjectTasks(projectsApi, workspace?.id ?? '', id ?? '', {
                archived: archivedMode === 'show',
                archivedOnly: archivedMode === 'only' || undefined,
                assigned: assignedFilter,
                assignee: assigneeFilters.length
                    ? assigneeFilters.map((m) => m.user_id)
                    : undefined,
                completed: completedMode === 'show',
                completedOnly: completedMode === 'only' || undefined,
                dueAfter: dueQuery.dueAfter,
                dueBefore: dueQuery.dueBefore,
                labels: labelFilter || undefined,
                name: nameFilter || undefined,
                order,
                orderDesc,
                range,
                status: statusFilters.length ? statusFilters : undefined,
                // Subtasks are listed under their parent: with a filter
                // on, those that match, nested in their parent's row;
                // every parent unfolded, all of them, the done ones too
                // (folded into "3 done"), in the same request.
                ...(filtering
                    ? { subTasks: ProjectsIdTasksGetSubTasksEnum.Nested }
                    : showSubTasks
                      ? {
                            subTasks: ProjectsIdTasksGetSubTasksEnum.Nested,
                            subTasksCompleted: true,
                        }
                      : { topLevelOnly: true }),
                ...(milestonesEnabled
                    ? {
                          milestone: milestoneFilters.length
                              ? milestoneFilters
                              : undefined,
                          withMilestone: withMilestoneFilter,
                      }
                    : {}),
                ...(sprintsEnabled
                    ? {
                          sprint: sprintFilters.length
                              ? sprintFilters
                              : undefined,
                          withSprint: withSprintFilter,
                      }
                    : {}),
                withDue: dueQuery.withDue,
                withStatus: withStatusFilter,
                withSubTasks: withSubTasksFilter,
            }),
        PAGE_SIZE,
        [
            projectsApi,
            workspace,
            id,
            nameFilter,
            assigneeFilters,
            assignedFilter,
            statusFilters,
            withStatusFilter,
            milestonesEnabled,
            milestoneFilters,
            withMilestoneFilter,
            labelFilter,
            sprintsEnabled,
            sprintFilters,
            withSprintFilter,
            dueQuery,
            archivedMode,
            completedMode,
            withSubTasksFilter,
            order,
            orderDesc,
            filtering,
            showSubTasks,
            refreshVersion,
            // Statuses replaced: tasks went back to todo.
            statusesRound,
        ],
        '@busypeople/app/pages/workspace/projects/tasks/list:tasks',
    );
    // The facets' counts, while the panel is open (the whole project's).
    const labelCounts = useProjectLabelCounts(facetsOpen, refreshVersion);
    // The server refused the label filter: said under it, not as a failure.
    const labelError = labelFilter ? labelFilterServerError(error) : null;
    // A label clicked in the list: the list narrowed to it.
    const filterOnLabel = (label: IItemLabel) =>
        setLabelFilter((current) =>
            addLabelFilterTerm(current, label.category.name, label.value.name),
        );

    // A new list: its parents' subtasks asked again, or with a filter on,
    // those that match as it gives them (the others shown on demand).
    React.useEffect(() => {
        setSubStates(new Map());
        setFoldedInAll(new Set());
    }, [/* effect dep */ resetKey]);
    // Nested in the list (a filter on, or every parent unfolded): each
    // parent's subtasks as it gives them; filtered, only those that match.
    const nested = filtering || showSubTasks;
    React.useEffect(() => {
        if (!nested) return;
        setSubStates((prev) => {
            let next: Map<string, SubTaskState> | null = null;
            for (const t of tasks) {
                if (prev.has(t.id)) continue;
                next ??= new Map(prev);
                next.set(t.id, {
                    kind: 'loaded',
                    partial: filtering,
                    tasks: t.sub_tasks ?? [],
                });
            }
            return next ?? prev;
        });
    }, [filtering, nested, tasks]);

    // One parent unfolded at a time: its subtasks, loaded once each.
    React.useEffect(() => {
        if (nested) return;
        for (const t of tasks) {
            if (
                (t.sub_tasks_count ?? 0) > 0 &&
                isOpen(t.id) &&
                !subStates.has(t.id)
            ) {
                fetchSubTasks(t.id);
            }
        }
    }, [nested, tasks, isOpen, subStates, fetchSubTasks]);

    const allVisibleIds = useMemo(
        () => collectAllVisibleIds(tasks, isOpen, subStates),
        [tasks, isOpen, subStates],
    );
    const allVisibleSelected =
        allVisibleIds.length > 0 &&
        allVisibleIds.every((tid) => selectedIds.has(tid));

    const toggleTaskSelection = React.useCallback(
        (task: Task, checked: boolean) => {
            const ids = [
                task.id,
                ...collectVisibleDescendants(task.id, isOpen, subStates),
            ];
            setSelectedIds((prev) => {
                const next = new Set(prev);
                for (const tid of ids) {
                    if (checked) next.add(tid);
                    else next.delete(tid);
                }
                return next;
            });
        },
        [isOpen, subStates],
    );
    const toggleSelectAll = React.useCallback(
        (checked: boolean) => {
            if (!checked) {
                setSelectedIds(new Set());
                return;
            }
            setSelectedIds(new Set(allVisibleIds));
        },
        [allVisibleIds],
    );
    const clearSelection = React.useCallback(() => {
        setSelectedIds(new Set());
    }, []);

    const runBulkBatch = React.useCallback(
        async (
            patch: Omit<ProjectsPatchTasksBatchInput, 'task_ids'>,
            only?: string[],
            /** Saved first, before the batch (the parents completed one by one). */
            first?: () => Promise<unknown>,
        ) => {
            const ids = only ?? Array.from(selectedIds);
            if (!workspace || !id || (ids.length === 0 && !first)) return;
            setBulkSaving(true);
            setBulkError(false);
            try {
                await first?.();
                const chunks: string[][] = [];
                for (let i = 0; i < ids.length; i += BULK_BATCH_SIZE) {
                    chunks.push(ids.slice(i, i + BULK_BATCH_SIZE));
                }
                await Promise.all(
                    chunks.map((task_ids) =>
                        projectsApi.projectsIdTasksBatchPatch(
                            workspace.id,
                            id,
                            { task_ids, ...patch },
                        ),
                    ),
                );
                getLogger(
                    '@busypeople/app/pages/workspace/projects/tasks/list:runBulkBatch',
                ).debug('tasks updated in bulk', {
                    count: ids.length,
                    fields: Object.keys(patch),
                    projectId: id,
                });
            } catch (err) {
                // Some chunks may have been applied: the refresh below shows
                // what actually changed.
                getLogger(
                    '@busypeople/app/pages/workspace/projects/tasks/list:runBulkBatch',
                ).debug('bulk task update failed', {
                    count: ids.length,
                    fields: Object.keys(patch),
                    projectId: id,
                    ...describeError(err),
                });
                setBulkError(true);
            } finally {
                setBulkSaving(false);
                setSelectedIds(new Set());
                // The unfolded parents stay so, their subtasks asked again.
                setSubStates(new Map());
                setRefreshVersion((v) => v + 1);
                // Sprint task counts change with the sprint or the state.
                if (sprintsEnabled) reloadSprints();
            }
        },
        [
            workspace,
            id,
            selectedIds,
            projectsApi,
            sprintsEnabled,
            reloadSprints,
            getLogger,
        ],
    );

    const bulkAssign = React.useCallback(
        (userId: string) => runBulkBatch({ assignee: userId }),
        [runBulkBatch],
    );
    const bulkSetArchived = React.useCallback(
        (archived: boolean) => runBulkBatch({ archived }),
        [runBulkBatch],
    );
    // Only top-level tasks can belong to a milestone or a sprint: selected
    // sub-tasks are left out of a milestone or sprint change.
    const topLevelSelectedIds = useMemo(() => {
        const subTaskIds = new Set<string>();
        for (const state of subStates.values()) {
            if (state.kind === 'loaded') {
                for (const t of state.tasks) subTaskIds.add(t.id);
            }
        }
        const parentOf = new Map(
            tasks.map((t) => [t.id, t.parent_task ?? null]),
        );
        return Array.from(selectedIds).filter(
            (tid) => !subTaskIds.has(tid) && !parentOf.get(tid),
        );
    }, [selectedIds, subStates, tasks]);
    const bulkSetMilestone = React.useCallback(
        (milestone: string | null) =>
            runBulkBatch({ milestone }, topLevelSelectedIds),
        [runBulkBatch, topLevelSelectedIds],
    );
    const bulkSetSprint = React.useCallback(
        (sprint: number | null) =>
            runBulkBatch({ sprint }, topLevelSelectedIds),
        [runBulkBatch, topLevelSelectedIds],
    );

    // Tasks of the page read again since (heard live, completed from a
    // toast), shown in place of the loaded ones; and those deleted.
    const [fresh, setFresh] = useState<{
        deleted: Set<string>;
        tasks: Map<string, Task>;
    }>(() => ({ deleted: new Set(), tasks: new Map() }));
    // A new list (filters, sort, refresh): it's all fresh.
    React.useEffect(() => {
        setFresh({ deleted: new Set(), tasks: new Map() });
    }, [/* effect dep */ resetKey]);
    const putFresh = React.useCallback(
        (task: Task) => {
            setFresh((f) => {
                // Read again alone, it doesn't say whether it matches the
                // filter: as listed.
                const listed =
                    f.tasks.get(task.id) ?? tasks.find((t) => t.id === task.id);
                return {
                    ...f,
                    tasks: new Map(f.tasks).set(task.id, {
                        ...task,
                        matches: task.matches ?? listed?.matches,
                    }),
                };
            });
        },
        [tasks],
    );
    const shownTasks = useMemo(
        () =>
            tasks
                .filter((t) => !fresh.deleted.has(t.id))
                .map((t) => fresh.tasks.get(t.id) ?? t),
        [tasks, fresh],
    );

    // Completing parents with open subtasks: "Only the selected tasks" or
    // "Complete all", asked first. Each such parent is completed on its
    // own (the batch would neither cascade nor record a completion), the
    // rest in a batch; with "Complete all", their selected subtasks are
    // left to the cascade.
    const completeSelected = React.useCallback(
        async (completed: boolean) => {
            if (!workspace || !id) return;
            const ids = Array.from(selectedIds);
            const parents = completed
                ? shownTasks.filter(
                      (t) =>
                          selectedIds.has(t.id) &&
                          !t.parent_task &&
                          openSubTaskCount(t) > 0,
                  )
                : [];
            if (parents.length === 0) {
                await runBulkBatch({ completed });
                return;
            }
            const withSubTasks = await askCompleteParents(parents, ids.length);
            if (withSubTasks === null) return;
            const parentIds = new Set(parents.map((t) => t.id));
            const parentOf = new Map<string, string>();
            for (const [parentId, state] of subStates) {
                if (state.kind !== 'loaded') continue;
                for (const t of state.tasks) parentOf.set(t.id, parentId);
            }
            const rest = ids.filter(
                (tid) =>
                    !parentIds.has(tid) &&
                    !(withSubTasks && parentIds.has(parentOf.get(tid) ?? '')),
            );
            await runBulkBatch({ completed }, rest, () =>
                Promise.all(
                    parents.map((t) =>
                        projectsApi.projectsIdTasksTaskIdCompletedPut(
                            workspace.id,
                            id,
                            t.id,
                            withSubTasks
                                ? { completed: true, with_sub_tasks: true }
                                : { completed: true },
                        ),
                    ),
                ),
            );
        },
        [
            workspace,
            id,
            selectedIds,
            shownTasks,
            subStates,
            runBulkBatch,
            askCompleteParents,
            projectsApi,
        ],
    );
    const bulkSetCompleted = React.useCallback(
        (completed: boolean) => void completeSelected(completed),
        [completeSelected],
    );

    // Closing: done without being completed. The batch has no closed state,
    // so each task is closed on its own (a few at a time), its activity and
    // events recorded as when closed by hand. Parents with open subtasks:
    // "Only the selected tasks" or "Close all", asked first; with "Close
    // all", their selected subtasks are left to the cascade.
    const closeSelected = React.useCallback(async () => {
        if (!workspace || !id) return;
        const ids = Array.from(selectedIds);
        const parents = shownTasks.filter(
            (t) =>
                selectedIds.has(t.id) &&
                !t.parent_task &&
                openSubTaskCount(t) > 0,
        );
        let withSubTasks = false;
        if (parents.length > 0) {
            const answer = await askCompleteParents(
                parents,
                ids.length,
                'close',
            );
            if (answer === null) return;
            withSubTasks = answer;
        }
        const parentIds = new Set(parents.map((t) => t.id));
        const parentOf = new Map<string, string>();
        for (const [parentId, state] of subStates) {
            if (state.kind !== 'loaded') continue;
            for (const t of state.tasks) parentOf.set(t.id, parentId);
        }
        const targets = ids.filter(
            (tid) => !(withSubTasks && parentIds.has(parentOf.get(tid) ?? '')),
        );
        await runBulkBatch({}, [], async () => {
            for (let i = 0; i < targets.length; i += BULK_CLOSE_PARALLEL) {
                await Promise.all(
                    targets
                        .slice(i, i + BULK_CLOSE_PARALLEL)
                        .map((tid) =>
                            projectsApi.projectsIdTasksTaskIdClosedPut(
                                workspace.id,
                                id,
                                tid,
                                withSubTasks && parentIds.has(tid)
                                    ? { closed: true, with_sub_tasks: true }
                                    : { closed: true },
                            ),
                        ),
                );
            }
        });
    }, [
        workspace,
        id,
        selectedIds,
        shownTasks,
        subStates,
        runBulkBatch,
        askCompleteParents,
        projectsApi,
    ]);
    const bulkClose = React.useCallback(
        () => void closeSelected(),
        [closeSelected],
    );

    /** Replaces, or adds, one of a parent's loaded subtasks. */
    const putSubTask = React.useCallback((parent: Task, sub: Task) => {
        setSubStates((prev) => {
            const state = prev.get(parent.id);
            if (state?.kind !== 'loaded') return prev;
            const has = state.tasks.some((t) => t.id === sub.id);
            const next = new Map(prev);
            next.set(parent.id, {
                ...state,
                tasks: has
                    ? state.tasks.map((t) => (t.id === sub.id ? sub : t))
                    : [...state.tasks, sub],
            });
            return next;
        });
    }, []);
    /** Drops one of a parent's loaded subtasks (deleted, moved away). */
    const dropSubTask = React.useCallback((parentId: string, subId: string) => {
        setSubStates((prev) => {
            const state = prev.get(parentId);
            if (state?.kind !== 'loaded') return prev;
            const next = new Map(prev);
            next.set(parentId, {
                ...state,
                tasks: state.tasks.filter((t) => t.id !== subId),
            });
            return next;
        });
    }, []);

    // Everything read again, the unfolded parents' subtasks too.
    const reloadAll = React.useCallback(() => {
        setSubStates(new Map());
        setRefreshVersion((v) => v + 1);
    }, []);
    useMissedChanges(reloadAll);

    // Dragging a row under another task, or a subtask out of its parent.
    const draggedRef = React.useRef<{ hasSubs: boolean; task: Task } | null>(
        null,
    );
    const refreshAfterDrag = React.useRef(false);

    // Heard live: an unfolded group read again, a task of the page (its
    // counts, its state) read again, gathered over a short burst.
    const onBatch = React.useRef<(keys: Set<string>) => void>(() => {});
    React.useEffect(() => {
        onBatch.current = (keys) => {
            if (keys.size > LIVE_READS_MAX) {
                reloadAll();
                return;
            }
            for (const key of keys) {
                if (key === 'list') {
                    // Not under a row being dragged: once it is dropped.
                    if (draggedRef.current) refreshAfterDrag.current = true;
                    else refresh();
                    continue;
                }
                const [kind, taskId, subId] = key.split(':') as [
                    string,
                    string,
                    string | undefined,
                ];
                if (kind === 'sub' && subId) {
                    // A filtered group: the subtask read again in place,
                    // dropped once deleted or moved away.
                    if (!workspace || !id) continue;
                    projectsApi
                        .projectsIdTasksTaskIdGet(workspace.id, id, subId)
                        .then((res) => {
                            const parent = shownTasks.find(
                                (t) => t.id === taskId,
                            );
                            if (res.data.parent_task === taskId && parent) {
                                putSubTask(parent, res.data);
                            } else {
                                dropSubTask(taskId, subId);
                            }
                        })
                        .catch((err: unknown) => {
                            if (isNotFoundError(err)) {
                                dropSubTask(taskId, subId);
                                return;
                            }
                            getLogger(
                                '@busypeople/app/pages/workspace/projects/tasks/list:live',
                            ).debug('failed to read a changed sub-task again', {
                                error: describeError(err),
                                projectId: id,
                                taskId: subId,
                            });
                        });
                    continue;
                }
                if (kind === 'group') {
                    if (subStates.get(taskId)?.kind === 'loaded') {
                        fetchSubTasks(taskId, true);
                    }
                    continue;
                }
                if (!workspace || !id) continue;
                projectsApi
                    .projectsIdTasksTaskIdGet(workspace.id, id, taskId)
                    .then((res) => putFresh(res.data))
                    .catch((err: unknown) => {
                        getLogger(
                            '@busypeople/app/pages/workspace/projects/tasks/list:live',
                        ).debug('failed to read a changed task again', {
                            error: describeError(err),
                            projectId: id,
                            taskId,
                        });
                    });
            }
        };
    });
    const batcher = useMemo(
        () => createBatcher(LIVE_BATCH_MS, (keys) => onBatch.current(keys)),
        [],
    );
    React.useEffect(() => () => batcher.cancel(), [batcher]);
    // A group's change: all of it read again; filtered, only the subtask
    // (the list alone knows which ones match).
    const groupChanged = (parentId: string, subId: string) => {
        const state = subStates.get(parentId);
        if (state?.kind === 'loaded' && state.partial) {
            if (state.tasks.some((t) => t.id === subId)) {
                batcher.add(`sub:${parentId}:${subId}`);
            }
            return;
        }
        batcher.add(`group:${parentId}`);
    };
    useTaskEvents(id, (event) => {
        // Moved out of an unfolded group (under another parent, or a task
        // of its own now): that group read again.
        for (const [parentId, state] of subStates) {
            if (
                parentId !== event.parentTask &&
                state.kind === 'loaded' &&
                state.tasks.some((t) => t.id === event.id)
            ) {
                groupChanged(parentId, event.id);
            }
        }
        if (event.parentTask) {
            groupChanged(event.parentTask, event.id);
            const row = tasks.find((t) => t.id === event.id);
            if (!row) return;
            if (row.parent_task === event.parentTask) {
                // Listed with "Show subtasks": read again in place.
                batcher.add(`task:${event.id}`);
                return;
            }
            // A row of the list moved under a parent: shown there now.
            setFresh((f) => ({
                ...f,
                deleted: new Set(f.deleted).add(event.id),
            }));
            return;
        }
        if (!shownTasks.some((t) => t.id === event.id)) {
            if (event.type === 'task.deleted') return;
            // Taken off as it went under a parent, and back.
            setFresh((f) => {
                if (!f.deleted.has(event.id)) return f;
                const deleted = new Set(f.deleted);
                deleted.delete(event.id);
                return { ...f, deleted };
            });
            // Created, or it may match now: only the list knows, and where
            // it goes. While more pages are to be loaded, a changed one is
            // likely further down.
            if (event.type === 'task.created' || done) batcher.add('list');
            return;
        }
        if (event.type === 'task.deleted') {
            setFresh((f) => ({
                ...f,
                deleted: new Set(f.deleted).add(event.id),
            }));
            return;
        }
        batcher.add(`task:${event.id}`);
    });
    // A comment written or deleted: its row read again, for its count.
    useTaskCommentEvents(id, (event) => {
        if (event.commentsCount === null) return;
        if (event.parentTask) {
            groupChanged(event.parentTask, event.task);
            if (!tasks.some((t) => t.id === event.task)) return;
        } else if (!tasks.some((t) => t.id === event.task)) {
            return;
        }
        batcher.add(`task:${event.task}`);
    });

    const role = useProjectRole(id);
    const canEditTasks = role !== 'loading' && canEditProjectTasks(role);
    const moveTask = useMoveTask();
    const leavesWarning = useLeavesWarning();
    // A drop that takes a task out of its milestone or sprint, asked first.
    const [pendingMove, setPendingMove] = useState<{
        task: Task;
        to: RowDrop;
        warning: string;
    } | null>(null);
    const [pendingOpen, setPendingOpen] = useState(false);
    const applyMove = React.useCallback(
        async (task: Task, to: RowDrop) => {
            const moved = await moveTask(
                task,
                'after' in to
                    ? { after: to.after, parentTask: to.parentTask }
                    : { parentTask: to.parentTask },
            );
            if (!moved) return;
            // Shown where it went: its new parent unfolded.
            if (to.parentTask) setFold([to.parentTask], true);
            // The unfolded parents stay so, their subtasks asked again.
            setSubStates(new Map());
            setRefreshVersion((v) => v + 1);
        },
        [moveTask, setFold],
    );
    const rowDrag = useMemo<IRowDrag | undefined>(
        () =>
            canEditTasks
                ? {
                      drop: (target, zone) => {
                          const d = draggedRef.current;
                          return d
                              ? rowDrop(d.task, d.hasSubs, target, zone)
                              : null;
                      },
                      end: () => {
                          draggedRef.current = null;
                          if (refreshAfterDrag.current) refresh();
                          refreshAfterDrag.current = false;
                      },
                      onDrop: (target, zone) => {
                          const d = draggedRef.current;
                          draggedRef.current = null;
                          if (!d) return;
                          const to = rowDrop(d.task, d.hasSubs, target, zone);
                          if (!to) return;
                          // A top-level task going under a parent leaves
                          // its milestone and sprint.
                          const warning =
                              to.parentTask && !d.task.parent_task
                                  ? leavesWarning(d.task.number, {
                                        milestone: d.task.milestone
                                            ? milestones.find(
                                                  (m) =>
                                                      m.id === d.task.milestone,
                                              )?.name
                                            : undefined,
                                        sprint: d.task.sprint ?? undefined,
                                    })
                                  : null;
                          if (warning) {
                              setPendingMove({ task: d.task, to, warning });
                              setPendingOpen(true);
                              return;
                          }
                          void applyMove(d.task, to);
                      },
                      start: (task) => {
                          const state = subStates.get(task.id);
                          draggedRef.current = {
                              hasSubs:
                                  (task.sub_tasks_count ?? 0) > 0 ||
                                  (state?.kind === 'loaded' &&
                                      state.tasks.length > 0),
                              task,
                          };
                      },
                  }
                : undefined,
        [
            canEditTasks,
            subStates,
            milestones,
            applyMove,
            leavesWarning,
            refresh,
        ],
    );

    const tickSubTask = React.useCallback(
        async (parent: Task, sub: Task, done: boolean) => {
            if (!workspace || !id) return;
            try {
                // A closed one unticked: reopened as closed.
                const res =
                    !done && sub.closed
                        ? await projectsApi.projectsIdTasksTaskIdClosedPut(
                              workspace.id,
                              id,
                              sub.id,
                              { closed: false },
                          )
                        : await projectsApi.projectsIdTasksTaskIdCompletedPut(
                              workspace.id,
                              id,
                              sub.id,
                              { completed: done },
                          );
                putSubTask(parent, res.data);
                // Its last open one: "Complete #120 too?".
                offerCompleteParent(res.data, {
                    onParentCompleted: putFresh,
                    parentDone: !!parent.completed_at,
                });
            } catch (err) {
                getLogger(
                    '@busypeople/app/pages/workspace/projects/tasks/list:tickSubTask',
                ).debug('failed to tick a sub-task', {
                    error: describeError(err),
                    projectId: id,
                    taskId: sub.id,
                });
                toast.error(__('The subtask could not be updated.'));
            }
        },
        [
            workspace,
            id,
            projectsApi,
            putSubTask,
            offerCompleteParent,
            putFresh,
            getLogger,
            __,
        ],
    );

    // Rejected: the quick add says it under its field.
    const addSubTask = React.useCallback(
        async (parent: Task, name: string) => {
            if (!workspace || !id) return;
            const res = await projectsApi.projectsIdTasksPost(
                workspace.id,
                id,
                {
                    name,
                    parent_task: parent.id,
                },
            );
            putSubTask(parent, res.data);
        },
        [workspace, id, projectsApi, putSubTask],
    );

    // A card's status menu (null: back to Todo). A status that completes
    // asks about open subtasks first, as completing does.
    const completing = [...completingIds(statuses)].join(',');
    const setTaskStatus = React.useCallback(
        async (task: Task, status: null | string) => {
            if (!workspace || !id) return;
            const completes =
                !!status &&
                !task.completed_at &&
                completing.split(',').includes(status);
            const withSubTasks = completes
                ? await askCompleteParent(task)
                : false;
            if (withSubTasks === null) return;
            try {
                if (withSubTasks) {
                    await projectsApi.projectsIdTasksTaskIdCompletedPut(
                        workspace.id,
                        id,
                        task.id,
                        { completed: true, with_sub_tasks: true },
                    );
                }
                const res = await projectsApi.projectsIdTasksTaskIdPatch(
                    workspace.id,
                    id,
                    task.id,
                    { status },
                );
                putFresh(res.data);
                // A subtask's last open one: "Complete #120 too?".
                if (completes) {
                    offerCompleteParent(res.data, {
                        onParentCompleted: putFresh,
                    });
                }
            } catch (err) {
                getLogger(
                    '@busypeople/app/pages/workspace/projects/tasks/list:setTaskStatus',
                ).debug('failed to change a task status', {
                    error: describeError(err),
                    projectId: id,
                    taskId: task.id,
                });
                toast.error(__('The status could not be changed.'));
            }
        },
        [
            workspace,
            id,
            completing,
            askCompleteParent,
            projectsApi,
            putFresh,
            offerCompleteParent,
            getLogger,
            __,
        ],
    );

    const cards = useMediaQuery(CARDS_QUERY);

    const tableRef = React.useRef<HTMLTableElement>(null);
    /** The fold keys: → unfolds, ← folds or goes to the parent, Shift+→
     *  unfolds every parent. */
    const onRowKeyDown = (
        e: React.KeyboardEvent<HTMLTableRowElement>,
        task: Task,
        parent: Task | null,
    ) => {
        const target = e.target as HTMLElement;
        const subState = subStates.get(task.id);
        const hasSubTasks =
            !parent &&
            ((task.sub_tasks_count ?? 0) > 0 ||
                (subState?.kind === 'loaded' && subState.tasks.length > 0));
        const action = foldKeyAction(e, {
            fromField:
                target.isContentEditable ||
                target instanceof HTMLInputElement ||
                target instanceof HTMLTextAreaElement,
            hasSubTasks,
            isSubTask: !!parent,
            open: isOpen(task.id),
        });
        if (!action) return;
        e.preventDefault();
        switch (action) {
            case 'unfold':
                setFold([task.id], true);
                break;
            case 'fold':
                setFold([task.id], false);
                break;
            case 'unfold-all':
                setFold(
                    tasks
                        .filter((t) => (t.sub_tasks_count ?? 0) > 0)
                        .map((t) => t.id),
                    true,
                );
                break;
            case 'to-parent':
                tableRef.current
                    ?.querySelector<HTMLElement>(
                        `[data-task-link="${parent!.id}"]`,
                    )
                    ?.focus();
                break;
        }
    };

    // The project page around it holds the header (its tabs, its actions).

    const setSort = (key: SortKey) => {
        if (order === key) {
            setOrderDesc((d) => !d);
            return;
        }
        setOrder(key);
        setOrderDesc(false);
    };

    const scrollRef = React.useRef<HTMLDivElement>(null);
    React.useEffect(() => {
        if (scrollRef.current) {
            scrollRef.current.scrollTop = 0;
        }
    }, [/* effect dep */ resetKey]);

    const showDoneColumn =
        (showArchived || showCompleted) && columnVisibility.done;
    const effectiveVisibility: ColumnVisibility = {
        ...columnVisibility,
        done: showDoneColumn,
    };
    // Mandatory: chevron-cog column + name column. Plus each visible optional
    // column.
    const columnCount =
        2 + Object.values(effectiveVisibility).filter((v) => v).length;

    return (
        <div
            className={cn(
                'flex',
                'flex-1',
                'flex-col',
                'gap-4',
                'min-h-0',
                'w-full',
            )}
        >
            {/* A refused label filter is said under the filter. */}
            {error && !labelError && (
                <Alert variant="destructive">
                    <AlertTitle>{__('Error')}</AlertTitle>
                    <AlertDescription>
                        {__('Failed to load tasks.')}
                    </AlertDescription>
                </Alert>
            )}
            {bulkError && (
                <Alert variant="destructive">
                    <AlertTitle>{__('Error')}</AlertTitle>
                    <AlertDescription>
                        {__(
                            'Failed to update the selected tasks. Some of them may not have changed.',
                        )}
                    </AlertDescription>
                </Alert>
            )}

            <ProjectTasksListHeader
                archivedMode={archivedMode}
                assignedFilter={assignedFilter}
                assigneeFilters={assigneeFilters}
                bulkAssign={bulkAssign}
                bulkClose={bulkClose}
                bulkSaving={bulkSaving}
                bulkSetArchived={bulkSetArchived}
                bulkSetCompleted={bulkSetCompleted}
                bulkSetMilestone={bulkSetMilestone}
                bulkSetSprint={bulkSetSprint}
                canEdit={canEditTasks}
                clearSelection={clearSelection}
                compact={cards}
                completedMode={completedMode}
                dueFilter={dueFilter}
                facetsOpen={facetsOpen}
                labelFilter={labelFilter}
                labelFilterError={labelError}
                luxonLocale={locale?.luxonCode}
                milestoneFilters={milestoneFilters}
                nameFilter={nameFilter}
                phoneTools={
                    cards ? (
                        <ProjectTasksListPhoneToolbar
                            allVisibleSelected={allVisibleSelected}
                            assignedFilter={assignedFilter}
                            assigneeFilters={assigneeFilters}
                            canShowDone={showArchived || showCompleted}
                            columnOrder={columnOrder}
                            columnVisibility={columnVisibility}
                            dueFilter={dueFilter}
                            nameFilter={nameFilter}
                            order={order}
                            orderDesc={orderDesc}
                            projectId={id ?? ''}
                            setAssignedFilter={updateAssignedFilter}
                            setAssigneeFilters={setAssigneeFilters}
                            setColumnVisibility={setColumnVisibility}
                            setDueFilter={setDueFilter}
                            setNameFilter={setNameFilter}
                            setOrder={setOrder}
                            setOrderDesc={setOrderDesc}
                            setStatusFilters={setStatusFilters}
                            setWithStatusFilter={updateWithStatusFilter}
                            statuses={statuses}
                            statusFilters={statusFilters}
                            toggleSelectAll={toggleSelectAll}
                            withStatusFilter={withStatusFilter}
                        />
                    ) : undefined
                }
                projectId={id ?? ''}
                selectedCount={selectedIds.size}
                setArchivedMode={setArchivedMode}
                setAssignedFilter={updateAssignedFilter}
                setAssigneeFilters={setAssigneeFilters}
                setCompletedMode={setCompletedMode}
                setDueFilter={setDueFilter}
                setFacetsOpen={setFacetsOpen}
                setLabelFilter={setLabelFilter}
                setMilestoneFilters={setMilestoneFilters}
                setNameFilter={setNameFilter}
                setShowSubTasks={updateShowSubTasks}
                setSprintFilters={setSprintFilters}
                setStatusFilters={setStatusFilters}
                setWithMilestoneFilter={updateWithMilestoneFilter}
                setWithSprintFilter={updateWithSprintFilter}
                setWithStatusFilter={updateWithStatusFilter}
                setWithSubTasksFilter={setWithSubTasksFilter}
                showSubTasks={showSubTasks}
                sprintFilters={sprintFilters}
                statusById={statusById}
                statusFilters={statusFilters}
                topLevelSelectedCount={topLevelSelectedIds.length}
                withMilestoneFilter={withMilestoneFilter}
                withSprintFilter={withSprintFilter}
                withStatusFilter={withStatusFilter}
                withSubTasksFilter={withSubTasksFilter}
            />

            <div
                className={cn(
                    'flex',
                    'flex-1',
                    'gap-4',
                    'min-h-0',

                    cards && 'flex-col',
                )}
            >
                {facetsOpen && (
                    <LabelFacets
                        categories={labelCounts}
                        className={cn(
                            'border',
                            'overflow-y-auto',
                            'p-2',
                            'rounded-md',
                            'shrink-0',

                            cards ? ['max-h-64', 'w-full'] : 'w-56',
                        )}
                        value={labelFilter}
                        onChange={setLabelFilter}
                    />
                )}
                <div
                    className={cn(
                        'flex-1',
                        'min-h-0',
                        'min-w-0',
                        'overflow-auto',

                        !cards && ['border', 'rounded-md'],
                        // Room for the bulk bar over the last card.
                        cards && selectedIds.size > 0 && 'pb-24',
                    )}
                    ref={scrollRef}
                >
                    {cards ? (
                        <>
                            {tasks.length === 0 && done && (
                                <p
                                    className={cn(
                                        'py-4',
                                        'text-center',
                                        'text-muted-foreground',
                                        'text-sm',
                                    )}
                                >
                                    {__('No tasks match the current filters.')}
                                </p>
                            )}
                            <ul className={cn('flex', 'flex-col', 'gap-2')}>
                                {shownTasks.map((t) => (
                                    <ProjectTasksListCard
                                        key={t.id}
                                        luxonLocale={locale?.luxonCode}
                                        open={isOpen(t.id)}
                                        selectedIds={selectedIds}
                                        statusById={statusById}
                                        statuses={statuses}
                                        subState={subStates.get(t.id)}
                                        task={t}
                                        toggleFold={toggleFold}
                                        toggleTaskSelection={
                                            toggleTaskSelection
                                        }
                                        visibility={effectiveVisibility}
                                        workspace={workspace}
                                        workspacesApi={workspacesApi}
                                        onAddSubTask={
                                            canEditTasks
                                                ? addSubTask
                                                : undefined
                                        }
                                        onLabelClick={filterOnLabel}
                                        onSetStatus={
                                            canEditTasks
                                                ? setTaskStatus
                                                : undefined
                                        }
                                        onShowAllSubTasks={(t) =>
                                            showAllSubTasks(t.id)
                                        }
                                        onTickSubTask={
                                            canEditTasks
                                                ? tickSubTask
                                                : undefined
                                        }
                                    />
                                ))}
                            </ul>
                            {!done && (
                                <div className={cn('h-1')} ref={sentinelRef} />
                            )}
                        </>
                    ) : (
                        <table
                            className={cn('text-sm', 'w-full')}
                            ref={tableRef}
                        >
                            <ProjectTasksListTableHeader
                                allVisibleSelected={allVisibleSelected}
                                assignedFilter={assignedFilter}
                                assigneeFilters={assigneeFilters}
                                canShowDoneColumn={
                                    showArchived || showCompleted
                                }
                                columnOrder={columnOrder}
                                columnVisibility={columnVisibility}
                                dueFilter={dueFilter}
                                nameFilter={nameFilter}
                                order={order}
                                orderDesc={orderDesc}
                                projectId={id ?? ''}
                                setAssignedFilter={updateAssignedFilter}
                                setAssigneeFilters={setAssigneeFilters}
                                setColumnOrder={setColumnOrder}
                                setColumnVisibility={setColumnVisibility}
                                setDueFilter={setDueFilter}
                                setNameFilter={setNameFilter}
                                setSort={setSort}
                                setStatusFilters={setStatusFilters}
                                setWithStatusFilter={updateWithStatusFilter}
                                statuses={statuses}
                                statusFilters={statusFilters}
                                toggleSelectAll={toggleSelectAll}
                                visibility={effectiveVisibility}
                                withStatusFilter={withStatusFilter}
                            />
                            <tbody>
                                {tasks.length === 0 && done && (
                                    <tr>
                                        <td
                                            className={cn(
                                                'px-3',
                                                'py-4',
                                                'text-center',
                                                'text-muted-foreground',
                                            )}
                                            colSpan={columnCount}
                                        >
                                            {__(
                                                'No tasks match the current filters.',
                                            )}
                                        </td>
                                    </tr>
                                )}
                                {shownTasks.map((t) => (
                                    <ProjectTasksListRow
                                        columnCount={columnCount}
                                        columnOrder={columnOrder}
                                        doneShown={doneShown.has(t.id)}
                                        drag={rowDrag}
                                        key={t.id}
                                        luxonLocale={locale?.luxonCode}
                                        open={isOpen(t.id)}
                                        selectedIds={selectedIds}
                                        statusById={statusById}
                                        subState={subStates.get(t.id)}
                                        task={t}
                                        toggleFold={toggleFold}
                                        toggleTaskSelection={
                                            toggleTaskSelection
                                        }
                                        visibility={effectiveVisibility}
                                        workspace={workspace}
                                        workspacesApi={workspacesApi}
                                        onAddSubTask={
                                            canEditTasks
                                                ? addSubTask
                                                : undefined
                                        }
                                        onDoneShownChange={setTaskDoneShown}
                                        onLabelClick={filterOnLabel}
                                        onRowKeyDown={onRowKeyDown}
                                        onShowAllSubTasks={(t) =>
                                            showAllSubTasks(t.id)
                                        }
                                        onTickSubTask={
                                            canEditTasks
                                                ? tickSubTask
                                                : undefined
                                        }
                                    />
                                ))}
                                {!done && (
                                    <tr>
                                        <td colSpan={columnCount}>
                                            <div
                                                className={cn('h-1')}
                                                ref={sentinelRef}
                                            />
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    )}
                </div>
            </div>
            {cards && canEditTasks && (
                <ProjectTasksListBulkSheet
                    bulkAssign={bulkAssign}
                    bulkClose={bulkClose}
                    bulkSaving={bulkSaving}
                    bulkSetArchived={bulkSetArchived}
                    bulkSetCompleted={bulkSetCompleted}
                    bulkSetMilestone={bulkSetMilestone}
                    bulkSetSprint={bulkSetSprint}
                    clearSelection={clearSelection}
                    projectId={id ?? ''}
                    selectAll={() => toggleSelectAll(true)}
                    selectedCount={selectedIds.size}
                    topLevelSelectedCount={topLevelSelectedIds.length}
                />
            )}
            {completeParentDialog}
            <AlertDialog open={pendingOpen} onOpenChange={setPendingOpen}>
                <AlertDialogContent className={cn('sm:max-w-md')}>
                    <AlertDialogHeader>
                        <AlertDialogTitle>
                            {__(
                                'Move #%d under another task?',
                                pendingMove?.task.number ?? 0,
                            )}
                        </AlertDialogTitle>
                        <AlertDialogDescription>
                            {pendingMove?.warning}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>{__('Cancel')}</AlertDialogCancel>
                        <AlertDialogAction
                            onClick={() => {
                                if (pendingMove) {
                                    void applyMove(
                                        pendingMove.task,
                                        pendingMove.to,
                                    );
                                }
                            }}
                        >
                            {__('Move')}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
};

export default ProjectTasksList;
