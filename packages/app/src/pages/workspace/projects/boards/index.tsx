import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router';

import { BoardFormSheet } from '@busypeople/app/pages/workspace/projects/boards/form-sheet';
import {
    type Board,
    canEditBoard,
    canShareBoard,
} from '@busypeople/app/pages/workspace/projects/boards/permissions';
import type { IBoardFilters } from '@busypeople/app/pages/workspace/projects/kanban/rules';
import { KanbanView } from '@busypeople/app/pages/workspace/projects/kanban/view';
import { useProjectMilestones } from '@busypeople/app/pages/workspace/projects/milestones/context';
import {
    isUUID,
    useCurrentProject,
} from '@busypeople/app/pages/workspace/projects/project-context';
import { useProjectOutlet } from '@busypeople/app/pages/workspace/projects/project-outlet';
import {
    boardTab,
    type ProjectTab,
    projectTabHref,
    useSaveProjectTab,
} from '@busypeople/app/pages/workspace/projects/project-tab';
import {
    boardSprintFilter,
    CURRENT_SPRINT,
} from '@busypeople/app/pages/workspace/projects/sprints/rules';
import { describeError } from '@busypeople/lib/error/describe';
import { isNotFoundError } from '@busypeople/lib/error/service.error';
import {
    Alert,
    AlertDescription,
    AlertTitle,
} from '@busypeople/ui/components/alert';
import { Badge } from '@busypeople/ui/components/badge';
import { Button } from '@busypeople/ui/components/button';
import { User } from '@busypeople/ui/components/user';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAuth from '@busypeople/ui/hooks/auth/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import useWorkspaceState from '@busypeople/ui/hooks/workspace/use-state';
import { cn } from '@busypeople/ui/lib/utils';

import { Flag, IterationCw, Settings2, Tags, Users } from 'lucide-react';

/**
 * Custom board tab of the project page
 * (`/projects/:projectSlug/boards/:boardSlug`):
 * the kanban with the board's columns and filters, and a button to edit it
 * for its owner, or for admins.
 *
 * Any project member can open any board of the project by its link, even
 * another member's private board. A board that no longer exists sends back
 * to the general board. A link made before slugs (with the board id) is
 * redirected to the slug URL.
 */
const ProjectBoard = () => {
    const { __ } = useI18N();
    const { boardSlug = '' } = useParams<{ boardSlug: string }>();
    const {
        project,
        projectId: id,
        slug: projectSlug,
        statusesRound,
    } = useCurrentProject();
    const navigate = useNavigate();
    const { projects: projectsApi, workspaces: workspacesApi } = useAPI();
    const { workspace } = useWorkspace();
    const { user } = useAuth();
    const { getLogger } = useLogger();
    const { canAdmin, reloadBoards } = useProjectOutlet();
    const { readOnly } = useWorkspaceState();
    const { byId: milestoneById } = useProjectMilestones();
    const saveTab = useSaveProjectTab();

    const [board, setBoard] = useState<Board | null>(null);
    const [error, setError] = useState(false);
    const [editing, setEditing] = useState(false);

    // Goes to the board's URL, and remembers it as the project's tab.
    const goTo = useCallback(
        (tab: ProjectTab) => {
            saveTab(id, tab);
            navigate(projectTabHref(projectSlug, tab), { replace: true });
        },
        [saveTab, navigate, id, projectSlug],
    );

    useEffect(() => {
        if (!workspace) return;
        // Already loaded, for example after a save that changed the slug.
        if (board?.slug === boardSlug) return;
        let cancelled = false;
        setBoard(null);
        setError(false);
        projectsApi
            .projectsIdBoardsBySlugSlugGet(workspace.id, id, boardSlug)
            .catch((err: unknown) => {
                // A link with the board id: find the board by id.
                if (isNotFoundError(err) && isUUID(boardSlug)) {
                    getLogger(
                        '@busypeople/app/pages/workspace/projects/boards/index:useEffect',
                    ).debug('board slug not found, loading it by id', {
                        boardId: boardSlug,
                        projectId: id,
                    });
                    return projectsApi.projectsIdBoardsBoardIdGet(
                        workspace.id,
                        id,
                        boardSlug,
                    );
                }
                throw err;
            })
            .then((res) => {
                if (cancelled) return;
                if (res.data.slug !== boardSlug) {
                    goTo(boardTab(res.data.slug));
                }
                setBoard(res.data);
            })
            .catch((err: unknown) => {
                if (cancelled) return;
                getLogger(
                    '@busypeople/app/pages/workspace/projects/boards/index:useEffect',
                ).debug('failed to load board', {
                    error: describeError(err),
                    notFound: isNotFoundError(err),
                    projectId: id,
                });
                if (isNotFoundError(err)) {
                    // Deleted meanwhile, or a stale link or saved tab.
                    reloadBoards();
                    goTo('kanban');
                } else {
                    setError(true);
                }
            });
        return () => {
            cancelled = true;
        };
        // `board` is left out: only a new URL loads a board.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [projectsApi, workspace, id, boardSlug, reloadBoards, goTo, getLogger]);

    // The project's statuses replaced: the board may have lost columns
    // (reset to every status), read it again.
    const boardId = board?.id;
    useEffect(() => {
        if (!workspace || !boardId || statusesRound === 0) return;
        let cancelled = false;
        projectsApi
            .projectsIdBoardsBoardIdGet(workspace.id, id, boardId)
            .then((res) => {
                if (!cancelled) setBoard(res.data);
            })
            .catch((err: unknown) => {
                getLogger(
                    '@busypeople/app/pages/workspace/projects/boards/index:statuses',
                ).debug('failed to read the board again', {
                    error: describeError(err),
                    projectId: id,
                });
            });
        return () => {
            cancelled = true;
        };
        // Only a statuses change reads the board again.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [/* effect dep */ statusesRound]);

    const filters = useMemo<IBoardFilters | undefined>(
        () =>
            board
                ? {
                      archived: board.include_archived,
                      assignees: board.assignees,
                      labels: board.labels,
                      milestones: board.milestones,
                      sprints: boardSprintFilter(board),
                  }
                : undefined,
        [board],
    );

    if (error) {
        return (
            <Alert variant="destructive">
                <AlertTitle>{__('Error')}</AlertTitle>
                <AlertDescription>
                    {__('Failed to load board.')}
                </AlertDescription>
            </Alert>
        );
    }
    if (!board || !filters || !workspace) {
        return null;
    }

    // An archived project's boards are read-only, its owner's too (and
    // every board of a read-only workspace).
    const canEdit =
        !project.archived_at &&
        !readOnly &&
        canEditBoard(board, user?.id, canAdmin);
    const canShare = canShareBoard(canAdmin);

    return (
        <div className={cn('flex', 'flex-col', 'gap-4')}>
            <div
                className={cn(
                    'flex',
                    'flex-wrap',
                    'gap-2',
                    'items-center',
                    'text-sm',
                )}
            >
                {board.shared && (
                    <Badge variant="secondary">
                        <Users />
                        {__('Shared')}
                    </Badge>
                )}
                {board.assignees.map((userId) => (
                    <Badge key={userId} variant="outline">
                        <User
                            api={workspacesApi}
                            id={userId}
                            workspaceId={workspace.id}
                        />
                    </Badge>
                ))}
                {board.milestones.map((milestoneId) => (
                    <Badge key={milestoneId} variant="outline">
                        <Flag />
                        {milestoneById.get(milestoneId)?.name ?? '…'}
                    </Badge>
                ))}
                {board.labels && (
                    <Badge
                        className={cn('font-mono')}
                        title={__('Label filter')}
                        variant="outline"
                    >
                        <Tags />
                        {board.labels}
                    </Badge>
                )}
                {filters.sprints.map((v) => (
                    <Badge key={`sprint-${v}`} variant="outline">
                        <IterationCw />
                        {v === CURRENT_SPRINT
                            ? __('Current sprint')
                            : __('Sprint %s', v)}
                    </Badge>
                ))}
                {board.include_archived && (
                    <Badge variant="outline">
                        {__('Archived tasks shown')}
                    </Badge>
                )}
                {(canEdit || canShare) && (
                    <Button
                        className={cn('ml-auto')}
                        size="sm"
                        variant="outline"
                        onClick={() => setEditing(true)}
                    >
                        <Settings2 />
                        {__('Edit board')}
                    </Button>
                )}
            </div>
            <KanbanView
                filters={filters}
                includeCompleted={board.include_completed}
                includeTodo={board.include_todo}
                projectId={id}
                statuses={board.statuses}
                workspaceId={workspace.id}
            />
            <BoardFormSheet
                board={board}
                canEdit={canEdit}
                canShare={canShare}
                open={editing}
                projectId={id}
                workspaceId={workspace.id}
                onDeleted={() => {
                    reloadBoards();
                    goTo('kanban');
                }}
                onOpenChange={setEditing}
                onSaved={(saved) => {
                    setBoard(saved);
                    reloadBoards();
                    // A rename may give the board a new slug.
                    if (saved.slug !== boardSlug) {
                        goTo(boardTab(saved.slug));
                    }
                }}
            />
        </div>
    );
};

export default ProjectBoard;
