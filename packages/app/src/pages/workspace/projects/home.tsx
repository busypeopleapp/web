import React from 'react';
import { Outlet, useMatch, useNavigate } from 'react-router';

import { ConnectDialog } from '@busypeople/app/pages/workspace/calendar/connect-dialog';
import { BoardFormSheet } from '@busypeople/app/pages/workspace/projects/boards/form-sheet';
import { canShareBoard } from '@busypeople/app/pages/workspace/projects/boards/permissions';
import { useProjectBoards } from '@busypeople/app/pages/workspace/projects/boards/use-boards';
import { ProjectGroupBadge } from '@busypeople/app/pages/workspace/projects/group-badge';
import { useCurrentProject } from '@busypeople/app/pages/workspace/projects/project-context';
import type { IProjectOutletContext } from '@busypeople/app/pages/workspace/projects/project-outlet';
import {
    boardOfTab,
    boardTab,
    parseProjectTab,
    projectPath,
    type ProjectTab,
    projectTabHref,
    useLastProjectBoard,
    useSaveProjectTab,
} from '@busypeople/app/pages/workspace/projects/project-tab';
import { useFavoriteAction } from '@busypeople/app/pages/workspace/projects/use-favorite-action';
import {
    canEditProjectTasks,
    useProjectRole,
} from '@busypeople/app/pages/workspace/projects/use-project-admin';
import {
    useProjectBreadcrumb,
    useProjectPage,
} from '@busypeople/app/pages/workspace/projects/use-project-page';
import { Button } from '@busypeople/ui/components/button';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@busypeople/ui/components/dropdown-menu';
import {
    Tabs,
    TabsContent,
    TabsList,
    TabsTrigger,
} from '@busypeople/ui/components/tabs';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQuery from '@busypeople/ui/hooks/api/use-query';
import useCalendars from '@busypeople/ui/hooks/calendars/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import useWorkspaceState from '@busypeople/ui/hooks/workspace/use-state';
import { cn } from '@busypeople/ui/lib/utils';

import {
    CalendarDays,
    CalendarPlus,
    Check,
    ChevronDown,
    LayoutDashboard,
    ListTodo,
    Pencil,
    Plus,
    SquareKanban,
    Tags,
    Users,
} from 'lucide-react';

const ProjectHome = () => {
    const { __, __p } = useI18N();
    const { project: data, projectId: id, slug } = useCurrentProject();
    const navigate = useNavigate();
    const { projects: projectsAPI } = useAPI();
    const { workspace } = useWorkspace();
    // The real role: an archived project's admins still reach its
    // settings, to unarchive it; everything else is read-only.
    const role = useProjectRole(id, { ignoreArchived: true });
    const archived = !!data.archived_at;
    // A read-only workspace: its role is `none`, and no board is added.
    const { readOnly } = useWorkspaceState();
    const manages = role === 'admin';
    const canAdmin = manages && !archived;
    const canEditTasks = !archived && canEditProjectTasks(role);
    const {
        boards,
        loaded: boardsLoaded,
        reload: reloadBoards,
    } = useProjectBoards(workspace?.id, id);
    const [creating, setCreating] = React.useState(false);

    // The URL picks the tab: /projects/:projectSlug is the overview,
    // /projects/:projectSlug/kanban the general board and
    // /projects/:projectSlug/boards/:boardSlug a custom board.
    // Changing tab changes the URL and remembers the tab for this project, so
    // links to it (see useProjectHref) open it on that tab.
    const saveTab = useSaveProjectTab();
    const boardSlug =
        useMatch('/projects/:projectSlug/boards/:boardSlug')?.params
            .boardSlug ?? null;
    const isKanban = useMatch('/projects/:projectSlug/kanban') !== null;
    const isTasks = useMatch('/projects/:projectSlug/tasks') !== null;
    const isCalendar = useMatch('/projects/:projectSlug/calendar') !== null;
    const { enabled: calendarsOn } = useCalendars();
    const tab: ProjectTab = boardSlug
        ? boardTab(boardSlug)
        : isKanban
          ? 'kanban'
          : isTasks
            ? 'tasks'
            : isCalendar
              ? 'calendar'
              : 'overview';
    // The Kanban tab opens the board last opened here.
    const { last: lastBoard, save: saveBoard } = useLastProjectBoard(id);
    const openTab = (next: ProjectTab) => {
        saveTab(id, next);
        if (next === 'kanban' || boardOfTab(next)) saveBoard(next);
        navigate(projectTabHref(slug, next));
    };
    const onBoard = tab === 'kanban' || boardOfTab(tab) !== null;

    // A board opened by its link but not in the list (another member's
    // private board) gets a temporary tab while it is open.
    const listed =
        boardSlug === null || boards.some((b) => b.slug === boardSlug);
    const { data: unlistedBoard } = useAPIQuery(
        () =>
            !listed && boardsLoaded && workspace && boardSlug
                ? projectsAPI.projectsIdBoardsBySlugSlugGet(
                      workspace.id,
                      id,
                      boardSlug,
                  )
                : Promise.resolve({ data: null }),
        [listed, boardsLoaded, projectsAPI, workspace, id, boardSlug],
        '@busypeople/app/pages/workspace/projects/home:unlistedBoard',
    );
    const tabBoards =
        !listed && unlistedBoard?.slug === boardSlug
            ? [...boards, unlistedBoard]
            : boards;
    // The board shown, when it isn't the general one.
    const shownBoard = tabBoards.find((b) => b.slug === boardOfTab(tab));

    // On the Calendar tab: add the project's calendar to a calendar app.
    const [subscribing, setSubscribing] = React.useState(false);
    const favorite = useFavoriteAction();
    const actions = [
        ...(tab === 'tasks' && canEditTasks
            ? [
                  {
                      href: projectPath(slug, 'new/task'),
                      icon: Plus,
                      label: __('Create task'),
                  },
              ]
            : []),
        ...(tab === 'calendar' && calendarsOn
            ? [
                  {
                      icon: CalendarPlus,
                      label: __('Add to a calendar app'),
                      onClick: () => setSubscribing(true),
                  },
              ]
            : []),
        {
            href: projectPath(slug, 'labels'),
            icon: Tags,
            label: __p('labels', 'Labels'),
        },
        ...(manages
            ? [
                  {
                      href: projectPath(slug, 'admin'),
                      icon: Pencil,
                      label: __('Edit project'),
                  },
              ]
            : []),
        ...(favorite ? [favorite] : []),
    ];
    const projectCrumbs = useProjectBreadcrumb();
    useProjectPage({
        actions,
        breadcrumb: projectCrumbs(),
        description: data.description || null,
        title: data.name,
    });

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
            {data.project_group && (
                <div className={cn('flex', 'items-center')}>
                    <ProjectGroupBadge group={data.project_group} />
                </div>
            )}
            <Tabs
                className={cn('@container/project-tabs')}
                // Every board shows under the Kanban tab.
                value={onBoard ? 'kanban' : tab}
                onValueChange={(v) => {
                    if (v !== 'kanban') {
                        openTab(parseProjectTab(v));
                        return;
                    }
                    // The board last opened, while it's still there.
                    const slugOfLast = boardOfTab(lastBoard);
                    openTab(
                        slugOfLast &&
                            !tabBoards.some((b) => b.slug === slugOfLast)
                            ? 'kanban'
                            : lastBoard,
                    );
                }}
            >
                <TabsList variant="glass">
                    {[
                        {
                            icon: LayoutDashboard,
                            label: __('Overview'),
                            value: 'overview',
                        },
                        {
                            icon: ListTodo,
                            label: __p('project-tab', 'Tasks'),
                            value: 'tasks',
                        },
                        ...(calendarsOn
                            ? [
                                  {
                                      icon: CalendarDays,
                                      label: __p('navigation', 'Calendar'),
                                      value: 'calendar',
                                  },
                              ]
                            : []),
                        {
                            icon: SquareKanban,
                            label: shownBoard
                                ? __p(
                                      'project-tab',
                                      'Kanban (%s)',
                                      shownBoard.name,
                                  )
                                : __p('project-tab', 'Kanban'),
                            value: 'kanban',
                        },
                    ].map(({ icon: Icon, label, value }) => (
                        // Icons only where the bar is narrow.
                        <TabsTrigger key={value} title={label} value={value}>
                            <Icon
                                aria-hidden
                                className={cn('@xl/project-tabs:hidden')}
                            />
                            <span
                                className={cn(
                                    '@xl/project-tabs:max-w-48',
                                    '@xl/project-tabs:not-sr-only',
                                    '@xl/project-tabs:truncate',
                                    'sr-only',
                                )}
                            >
                                {label}
                            </span>
                        </TabsTrigger>
                    ))}
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button
                                aria-label={__('Choose a board')}
                                className={cn(
                                    // Its ring inside: the bar clips it.
                                    'focus-visible:ring-2',
                                    'focus-visible:ring-inset',
                                    'ml-0.5',
                                    'rounded-full',
                                    'shrink-0',
                                    'w-7',
                                )}
                                size="icon-sm"
                                title={__('Choose a board')}
                                variant="ghost"
                            >
                                <ChevronDown aria-hidden />
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className={cn('w-56')}>
                            {[
                                {
                                    id: 'general',
                                    name: __p('board', 'General'),
                                    shared: false,
                                    tab: 'kanban' as ProjectTab,
                                },
                                ...tabBoards.map((b) => ({
                                    id: b.id,
                                    name: b.name,
                                    shared: b.shared,
                                    tab: boardTab(b.slug),
                                })),
                            ].map((b) => (
                                <DropdownMenuItem
                                    key={b.id}
                                    onSelect={() => openTab(b.tab)}
                                >
                                    <Check
                                        aria-hidden
                                        className={cn(
                                            tab !== b.tab && 'invisible',
                                        )}
                                    />
                                    <span className={cn('truncate')}>
                                        {b.name}
                                    </span>
                                    {b.shared && (
                                        <Users
                                            aria-label={__('Shared board')}
                                            className={cn(
                                                'ml-auto',
                                                'opacity-60',
                                            )}
                                        />
                                    )}
                                </DropdownMenuItem>
                            ))}
                            {!archived && !readOnly && (
                                <>
                                    <DropdownMenuSeparator />
                                    <DropdownMenuItem
                                        onSelect={() => setCreating(true)}
                                    >
                                        <Plus aria-hidden />
                                        {__('Add a board')}
                                    </DropdownMenuItem>
                                </>
                            )}
                        </DropdownMenuContent>
                    </DropdownMenu>
                </TabsList>
                <TabsContent value={onBoard ? 'kanban' : tab}>
                    <Outlet
                        context={
                            {
                                canAdmin,
                                canEditTasks,
                                project: data,
                                reloadBoards,
                            } satisfies IProjectOutletContext
                        }
                    />
                </TabsContent>
            </Tabs>
            <ConnectDialog
                target={
                    subscribing
                        ? {
                              calendar: {
                                  id,
                                  kind: 'project',
                                  name: data.name,
                              },
                              tab: 'link',
                          }
                        : null
                }
                onOpenChange={setSubscribing}
            />
            {workspace && (
                <BoardFormSheet
                    canEdit
                    canShare={canShareBoard(canAdmin)}
                    open={creating}
                    projectId={id}
                    workspaceId={workspace.id}
                    onOpenChange={setCreating}
                    onSaved={(board) => {
                        reloadBoards();
                        openTab(boardTab(board.slug));
                    }}
                />
            )}
        </div>
    );
};

export default ProjectHome;
