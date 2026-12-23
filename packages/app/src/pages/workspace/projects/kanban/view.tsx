import { useContext } from 'react';

import {
    type IBoardColumn,
    KanbanBoard,
} from '@busypeople/app/pages/workspace/projects/kanban/board';
import {
    boardStatuses,
    COMPLETED_COLUMN,
    type IBoardFilters,
    NO_FILTERS,
    TODO_COLUMN,
} from '@busypeople/app/pages/workspace/projects/kanban/rules';
import { CurrentProjectContext } from '@busypeople/app/pages/workspace/projects/project-context';
import {
    Alert,
    AlertDescription,
    AlertTitle,
} from '@busypeople/ui/components/alert';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQuery from '@busypeople/ui/hooks/api/use-query';
import useI18N from '@busypeople/ui/hooks/i18n/use';

interface IKanbanViewProps {
    /** Which tasks the board shows. Defaults to the general board's. */
    filters?: IBoardFilters;
    /** Show the Completed column, last. Defaults to true. */
    includeCompleted?: boolean;
    /** Show the Todo column, first. Defaults to true. */
    includeTodo?: boolean;
    projectId: string;
    /**
     * Active status columns, in display order. Empty (the default) shows
     * every status in workflow order.
     */
    statuses?: string[];
    workspaceId: string;
}

/**
 * A kanban board of the project: a Todo column for tasks without a status,
 * one column per active status, then a Completed column (without the tasks
 * completed by the status of a column, which stay there). Used by the
 * general board and by custom boards, which only differ by their columns
 * and filters.
 *
 * Files: the move rules and request building live in `rules.ts`, column
 * loading in `use-columns.ts`, drag and drop in `board.tsx`, the column in
 * `column.tsx` and the card in `card.tsx`.
 */
export const KanbanView = ({
    filters = NO_FILTERS,
    includeCompleted = true,
    includeTodo = true,
    projectId,
    statuses: active = [],
    workspaceId,
}: IKanbanViewProps) => {
    const { __, locale } = useI18N();
    const { projects: projectsApi } = useAPI();
    // The project's statuses changed (heard live): read again, the board
    // with them (tasks back to todo, columns gone).
    const statusesRound = useContext(CurrentProjectContext)?.statusesRound ?? 0;

    const { data, error } = useAPIQuery(
        () => projectsApi.projectsIdTaskStatusesGet(workspaceId, projectId),
        [projectsApi, workspaceId, projectId, /* effect dep */ statusesRound],
        '@busypeople/app/pages/workspace/projects/kanban/view:statuses',
    );

    if (error) {
        return (
            <Alert variant="destructive">
                <AlertTitle>{__('Error')}</AlertTitle>
                <AlertDescription>
                    {__('Failed to load task statuses.')}
                </AlertDescription>
            </Alert>
        );
    }
    if (!data) {
        return null;
    }

    const shown = boardStatuses(data.list, active);
    const columns: IBoardColumn[] = [
        ...(includeTodo ? [{ column: TODO_COLUMN, name: __('Todo') }] : []),
        ...shown.map((s) => ({
            color: s.color,
            column: s.id,
            completes: s.completes,
            fromGroup: s.scope === 'group',
            name: s.name,
        })),
        ...(includeCompleted
            ? [{ column: COMPLETED_COLUMN, name: __('Completed') }]
            : []),
    ];

    return (
        <KanbanBoard
            columns={columns}
            filters={filters}
            key={statusesRound}
            luxonLocale={locale?.luxonCode}
            projectId={projectId}
            statusById={new Map(data.list.map((s) => [s.id, s]))}
            workspaceId={workspaceId}
        />
    );
};
