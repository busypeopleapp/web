import * as React from 'react';
import { useLocation, useNavigate } from 'react-router';

import {
    PALETTE_USED_KEY as USED_KEY,
    type IPageActions,
    type IPaletteAction,
    type IPaletteContext,
} from '@busypeople/app/layouts/palette/context';
import { usePaletteGroups } from '@busypeople/app/layouts/palette/use-groups';
import { useReadRecent } from '@busypeople/app/layouts/palette/use-recent';
import { usePaletteSearch } from '@busypeople/app/layouts/palette/use-search';
import { useChatNames } from '@busypeople/app/pages/workspace/chats/use-chat-names';
import { NewPageDialog } from '@busypeople/app/pages/workspace/docs/templates';
import { documentPath } from '@busypeople/app/pages/workspace/docs/use-docs';
import { groupPath } from '@busypeople/app/pages/workspace/project-groups/group-context';
import {
    projectPath,
    taskPath,
    useProjectHref,
} from '@busypeople/app/pages/workspace/projects/project-tab';
import { isOrphanTopic } from '@busypeople/lib/chats/list';
import { describeError } from '@busypeople/lib/error/describe';
import { shortcutModifier } from '@busypeople/lib/keyboard/platform';
import {
    matchesPalette,
    parsePaletteQuery,
    type TaskState,
    taskState,
} from '@busypeople/lib/palette/query';
import type { RecentKind } from '@busypeople/lib/palette/recent';
import type {
    ProjectgroupsProjectGroupOutput,
    ProjectsFoundTaskOutput,
    ProjectsProjectOutput,
} from '@busypeople/server/client/api';
import {
    CommandPalette,
    type ICommandPaletteGroup,
    type ICommandPaletteItem,
} from '@busypeople/ui/components/command-palette';
import { KeyboardShortcuts } from '@busypeople/ui/components/keyboard-shortcuts';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAuth from '@busypeople/ui/hooks/auth/use';
import useCalendars from '@busypeople/ui/hooks/calendars/use';
import useChats from '@busypeople/ui/hooks/chats/use';
import useHeader from '@busypeople/ui/hooks/header/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import { useMemberDisplayName } from '@busypeople/ui/hooks/members/use-member';
import useStorage from '@busypeople/ui/hooks/storage/use';
import { useTheme } from '@busypeople/ui/hooks/theme/use';
import { useIsMobile } from '@busypeople/ui/hooks/use-mobile';
import useWorkspaceSettings from '@busypeople/ui/hooks/workspace-settings/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import useWorkspaceState from '@busypeople/ui/hooks/workspace/use-state';
import type { INavItem, INavModule } from '@busypeople/ui/layout/dashboard';
import { getIcon } from '@busypeople/ui/lib/icon';
import { isBot } from '@busypeople/ui/lib/member';

import {
    Activity,
    CalendarDays,
    FilePlus,
    FileText,
    Folder,
    FolderPlus,
    FolderTree,
    Keyboard,
    LayoutDashboard,
    ListTodo,
    MessageCircle,
    MessageSquare,
    Milestone,
    Monitor,
    Moon,
    PanelTop,
    Phone,
    Search,
    SquareCheckBig,
    SquareKanban,
    SquarePlus,
    Sun,
    SunMoon,
    Tags,
    Trash2,
    User,
    UsersRound,
    Video,
} from 'lucide-react';
import { DateTime } from 'luxon';
import { toast } from 'sonner';

/** Trips through the rail before the palette's tip is shown. */
const TIP_AFTER_TRIPS = 5;
/** The tip was shown once. */
const TIP_KEY = 'palette.tip';
/** Found in Go to and Actions when typing, at most. */
const MATCH_LIMIT = 6;

/** A level entered (Projects, a project…): its name and choices. */
interface ILevel {
    actions: IPaletteAction[];
    label: string;
}

interface IPaletteHostOptions {
    /** Who makes projects: workspace admins, and group admins. */
    canCreateProject: boolean;
    /** Who makes project groups: workspace admins. */
    canCreateProjectGroup: boolean;
    /** The rail's modules, the tools and the settings included. */
    modules: INavModule[];
    /** The user's active projects. */
    projects: ProjectsProjectOutput[];
}

const RECENT_ICONS: Record<RecentKind, IPaletteAction['icon']> = {
    chat: MessageCircle,
    document: FileText,
    project: Folder,
    task: SquareCheckBig,
};

/** Typing in a field: "?" is a character there, not the shortcut. */
function isTyping(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) return false;
    return (
        target.isContentEditable ||
        ['INPUT', 'SELECT', 'TEXTAREA'].includes(target.tagName)
    );
}

/** Its choices whose label or keywords hold every word of `text`. */
function filterActions(
    actions: IPaletteAction[],
    text: string,
): IPaletteAction[] {
    return text
        ? actions.filter((a) => matchesPalette(text, a.label, a.keywords))
        : actions;
}

/**
 * The command palette of the dashboard (⌘K / Ctrl+K), and the keyboard
 * shortcuts' help (?): its context for the pages, the elements to render,
 * and the dashboard's hooks (the panels' field, the rail's trips that
 * bring the tip).
 */
export function usePaletteHost({
    canCreateProject,
    canCreateProjectGroup,
    modules,
    projects,
}: IPaletteHostOptions): {
    context: IPaletteContext;
    element: React.ReactNode;
    onModuleSelect: () => void;
    onSearch: () => void;
} {
    const { __, __p, locale } = useI18N();
    const navigate = useNavigate();
    const { pathname } = useLocation();
    const store = useStorage();
    const isMobile = useIsMobile();
    const { users } = useAPI();
    const { user } = useAuth();
    const { workspace } = useWorkspace();
    // A read-only workspace: places, search and the app's own actions, but
    // nothing created.
    const { readOnly } = useWorkspaceState();
    const { getLogger } = useLogger();
    const { setTheme, theme } = useTheme();
    const { compact, setCompact } = useHeader();
    const { enabled: calendarsOn } = useCalendars();
    const { enabled: chatsOn } = useWorkspaceSettings().chats;
    const { chats } = useChats();
    const chatList = React.useMemo(() => [...chats.values()], [chats]);
    const chatName = useChatNames(chatList);
    const displayName = useMemberDisplayName();
    const projectHref = useProjectHref();
    const readRecent = useReadRecent();

    const [open, setOpen] = React.useState(false);
    const [query, setQuery] = React.useState('');
    const [scope, setScope] = React.useState<ILevel[]>([]);
    const [recent, setRecent] = React.useState(readRecent);
    const projectGroups = usePaletteGroups(open);
    // The page's actions, read when the palette renders.
    const [readPageActions, setReadPageActions] = React.useState<
        (() => IPageActions | null) | null
    >(null);
    const setPageActions = React.useCallback(
        (read: (() => IPageActions | null) | null) =>
            setReadPageActions(() => read),
        [],
    );
    const pageActions = open ? (readPageActions?.() ?? null) : null;
    const [shortcutsOpen, setShortcutsOpen] = React.useState(false);
    const [newPage, setNewPage] = React.useState(false);
    const workspaceId = workspace?.id;

    // The first opening: no tip any more on this browser, and the setup
    // step done, once per workspace (each has its checklist).
    // Not in a read-only workspace (a write): next time it's open again.
    const markUsed = React.useCallback(() => {
        store.set(USED_KEY, true, null);
        const stepKey = `${USED_KEY}.${workspaceId}`;
        if (!workspaceId || readOnly || store.get(stepKey)) return;
        store.set(stepKey, true, null);
        users
            .usersMeOnboardingPatch(workspaceId, { done: 'palette' })
            .catch((err: unknown) =>
                getLogger('@busypeople/app/layouts/palette').debug(
                    'the palette step was not marked done',
                    describeError(err),
                ),
            );
    }, [getLogger, readOnly, store, users, workspaceId]);

    const openPalette = React.useCallback(
        (text = '') => {
            setQuery(text);
            setScope([]);
            setRecent(readRecent());
            setOpen(true);
            markUsed();
        },
        [markUsed, readRecent],
    );

    // ⌘K / Ctrl+K, anywhere (in a field too); ? out of fields.
    React.useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (
                (e.metaKey || e.ctrlKey) &&
                !e.altKey &&
                !e.shiftKey &&
                e.key.toLowerCase() === 'k'
            ) {
                e.preventDefault();
                if (open) setOpen(false);
                else openPalette();
            } else if (
                e.key === '?' &&
                !e.metaKey &&
                !e.ctrlKey &&
                !e.altKey &&
                !open &&
                !isTyping(e.target)
            ) {
                e.preventDefault();
                setShortcutsOpen(true);
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [open, openPalette]);

    // The tip, once, to who goes through the rail a few times without the
    // palette.
    const trips = React.useRef(0);
    const tipText = React.useRef({ action: '', message: '' });
    const modifier = shortcutModifier(
        typeof navigator === 'undefined'
            ? ''
            : navigator.platform || navigator.userAgent,
    );
    React.useEffect(() => {
        tipText.current = {
            action: __('Try it'),
            message: isMobile
                ? __(
                      'Tip: the field at the top of each menu finds anything and goes anywhere.',
                  )
                : __(
                      'Tip: press %s to find anything and go anywhere.',
                      `${modifier}K`,
                  ),
        };
    });
    const onModuleSelect = React.useCallback(() => {
        trips.current += 1;
        if (
            trips.current < TIP_AFTER_TRIPS ||
            store.get(USED_KEY) ||
            store.get(TIP_KEY)
        ) {
            return;
        }
        store.set(TIP_KEY, true, null);
        toast(tipText.current.message, {
            action: {
                label: tipText.current.action,
                onClick: () => openPalette(),
            },
            duration: 10_000,
            id: 'palette-tip',
        });
    }, [openPalette, store]);

    const parsed = parsePaletteQuery(query);
    const inLevel = scope.length > 0;
    const { failed, found, loading } = usePaletteSearch(
        parsed,
        open && !inLevel,
    );

    const go = (href: string) => () => void navigate(href);
    const enter = (action: IPaletteAction) => {
        if (!action.children) return;
        setScope((s) => [
            ...s,
            { actions: action.children!(), label: action.label },
        ]);
        setQuery('');
    };
    const toItem =
        (group: string) =>
        (action: IPaletteAction): ICommandPaletteItem => ({
            excerpt: action.excerpt,
            icon: action.icon,
            id: `${group}:${action.id}`,
            label: action.label,
            marker: action.marker,
            meta: action.meta,
            onInside: action.children ? () => enter(action) : undefined,
            onSelect: action.run
                ? () => {
                      setOpen(false);
                      action.run!();
                  }
                : () => enter(action),
        });
    const group = (
        id: string,
        heading: string,
        actions: IPaletteAction[],
    ): ICommandPaletteGroup => ({
        heading,
        id,
        items: actions.map(toItem(id)),
    });

    // A deleted task's topic stays in the chats' menu, archived: not a place
    // to go to.
    const isGone = (chatId: string | undefined): boolean => {
        const chat = chatId ? chats.get(chatId) : undefined;
        return !!chat && isOrphanTopic(chat);
    };
    const recentShown = recent.filter(
        (r) => r.kind !== 'chat' || !isGone(r.id),
    );

    // --- Places ---------------------------------------------------------

    const navItemAction = (item: INavItem): IPaletteAction => ({
        icon: item.icon,
        id: item.href ?? item.label,
        label: item.label,
        meta: item.badge,
        run: item.href
            ? go(item.href)
            : () => {
                  item.onClick?.();
              },
    });

    const createTaskIn = (project: { name: string; slug: string }) =>
        go(projectPath(project.slug, 'new/task'));

    const projectAction = (project: ProjectsProjectOutput): IPaletteAction => ({
        children: () => [
            {
                icon: LayoutDashboard,
                id: 'overview',
                label: __('Overview'),
                run: go(projectPath(project.slug)),
            },
            {
                icon: ListTodo,
                id: 'tasks',
                label: __p('project-tab', 'Tasks'),
                run: go(projectPath(project.slug, 'tasks')),
            },
            ...(calendarsOn
                ? [
                      {
                          icon: CalendarDays,
                          id: 'calendar',
                          label: __p('navigation', 'Calendar'),
                          run: go(projectPath(project.slug, 'calendar')),
                      },
                  ]
                : []),
            {
                icon: SquareKanban,
                id: 'kanban',
                label: __p('project-tab', 'Kanban'),
                run: go(projectPath(project.slug, 'kanban')),
            },
            {
                icon: Milestone,
                id: 'milestones',
                label: __p('project-tab', 'Milestones'),
                run: go(projectPath(project.slug, 'milestones')),
            },
            {
                icon: FileText,
                id: 'documents',
                label: __p('navigation-workspace', 'Documents'),
                run: go(projectPath(project.slug, 'documents')),
            },
            {
                icon: UsersRound,
                id: 'members',
                label: __p('project-tab', 'Members'),
                run: go(projectPath(project.slug, 'members')),
            },
            {
                icon: Activity,
                id: 'activities',
                label: __p('project-tab', 'Activity'),
                run: go(projectPath(project.slug, 'activities')),
            },
            ...(readOnly
                ? []
                : [
                      {
                          icon: SquarePlus,
                          id: 'new-task',
                          label: __('Create a task in %s…', project.name),
                          run: createTaskIn(project),
                      },
                  ]),
        ],
        icon: getIcon({ default: Folder, lucide: project.lucide_icon }),
        id: project.id,
        keywords: [project.slug],
        label: project.name,
        run: go(projectHref(project)),
    });

    const groupAction = (
        group: ProjectgroupsProjectGroupOutput,
    ): IPaletteAction => ({
        icon: getIcon({ default: FolderTree, lucide: group.lucide_icon }),
        id: `group:${group.id}`,
        keywords: [group.slug],
        label: group.name,
        meta: __('Project group'),
        run: go(groupPath(group.slug)),
    });

    const projectsLevel = (): IPaletteAction[] => [
        ...projects.map(projectAction),
        ...projectGroups.map(groupAction),
        {
            icon: FolderTree,
            id: 'project-groups',
            label: __('Project groups'),
            run: go('/project-groups'),
        },
        ...(canCreateProject
            ? [
                  {
                      icon: FolderPlus,
                      id: 'new-project',
                      label: __('Create a project…'),
                      run: go('/new/project'),
                  },
              ]
            : []),
        ...(canCreateProjectGroup
            ? [
                  {
                      icon: FolderPlus,
                      id: 'new-project-group',
                      label: __('Create a project group…'),
                      run: go('/new/project-group'),
                  },
              ]
            : []),
    ];

    const documentsLevel = (): IPaletteAction[] => [
        {
            icon: FileText,
            id: 'all',
            label: __('All documents'),
            run: go('/docs'),
        },
        {
            icon: Search,
            id: 'search',
            label: __('Search the documents'),
            run: go('/docs/search'),
        },
        {
            icon: Tags,
            id: 'labels',
            label: __('Labels'),
            run: go('/docs/labels'),
        },
        {
            icon: Trash2,
            id: 'trash',
            label: __('Trash'),
            run: go('/docs/trash'),
        },
    ];

    // The rail's modules, each a level: its items (the projects, for
    // Projects; the documents' places, for Documents).
    const goTo: IPaletteAction[] = modules.map((module) => {
        const first = module.href ?? module.sections[0]?.items[0]?.href;
        return {
            children:
                module.id === 'projects'
                    ? projectsLevel
                    : module.id === 'documents'
                      ? documentsLevel
                      : () =>
                            module.sections.flatMap((s) =>
                                s.items
                                    .filter((i) => !isGone(i.key))
                                    .map(navItemAction),
                            ),
            icon: module.icon,
            id: module.id,
            label: module.label,
            run:
                module.id === 'projects'
                    ? go('/projects')
                    : first
                      ? go(first)
                      : undefined,
        };
    });

    // --- Actions --------------------------------------------------------

    // The project shown, where "Create a task…" makes it.
    const shownSlug = /^\/projects\/([^/]+)/.exec(pathname)?.[1];
    const here = shownSlug
        ? projects.find((p) => p.slug === decodeURIComponent(shownSlug))
        : undefined;
    const createTask: IPaletteAction = {
        children: () =>
            projects.map((p) => ({
                icon: getIcon({ default: Folder, lucide: p.lucide_icon }),
                id: p.id,
                label: __('In %s', p.name),
                run: createTaskIn(p),
            })),
        icon: SquarePlus,
        id: 'new-task',
        label: __('Create a task…'),
        meta: here?.name,
        run: here ? createTaskIn(here) : undefined,
    };
    const createPage: IPaletteAction = {
        icon: FilePlus,
        id: 'new-page',
        label: __('Create a page…'),
        run: () => setNewPage(true),
    };
    const createActions: IPaletteAction[] = readOnly
        ? []
        : [
              createTask,
              createPage,
              ...(canCreateProject
                  ? [
                        {
                            icon: FolderPlus,
                            id: 'new-project',
                            label: __('Create a project…'),
                            run: go('/new/project'),
                        },
                    ]
                  : []),
          ];

    const themes = [
        { icon: Sun, label: __p('Theme mode', 'Light'), value: 'light' },
        { icon: Moon, label: __p('Theme mode', 'Dark'), value: 'dark' },
        { icon: Monitor, label: __p('Theme mode', 'System'), value: 'system' },
    ] as const;
    const appActions: IPaletteAction[] = [
        {
            children: () =>
                themes.map((t) => ({
                    icon: t.icon,
                    id: t.value,
                    label: t.label,
                    meta: t.value === theme ? __('Current') : undefined,
                    run: () => setTheme(t.value),
                })),
            icon: SunMoon,
            id: 'theme',
            keywords: [__('dark'), __('light'), __('appearance')],
            label: __('Change the theme…'),
        },
        {
            icon: PanelTop,
            id: 'header',
            keywords: [__('compact header')],
            label: compact
                ? __('Use the full header')
                : __('Use the compact header'),
            run: () => setCompact(!compact),
        },
        {
            icon: Keyboard,
            id: 'shortcuts',
            label: __('Keyboard shortcuts'),
            meta: '?',
            run: () => setShortcutsOpen(true),
        },
    ];

    // --- People ---------------------------------------------------------

    const personAction = (
        member: (typeof found.members)[number],
    ): IPaletteAction => {
        const chat = `/chats/with/${member.user_id}`;
        const zone = member.time_zone;
        const time = zone
            ? DateTime.now()
                  .setZone(zone)
                  .setLocale(locale.luxonCode)
                  .toLocaleString(DateTime.TIME_SIMPLE)
            : null;
        return {
            children: () => [
                {
                    icon: MessageCircle,
                    id: 'message',
                    label: __('Send a message'),
                    run: go(chat),
                },
                // No calls with a bot.
                ...(isBot(member)
                    ? []
                    : [
                          {
                              icon: Phone,
                              id: 'call',
                              label: __('Start a call'),
                              run: go(`${chat}?call=audio`),
                          },
                          {
                              icon: Video,
                              id: 'video',
                              label: __('Start a video call'),
                              run: go(`${chat}?call=video`),
                          },
                      ]),
            ],
            icon: User,
            id: member.user_id,
            keywords: [member.email],
            label: displayName(member),
            meta: time ? __('%s for them', time) : undefined,
            run: go(chat),
        };
    };

    // A task found: its title, its number and project, why it isn't open,
    // and the words of its description that matched.
    const taskStates: Record<TaskState, string> = {
        archived: __p('task-state', 'Archived'),
        closed: __p('task-state', 'Closed'),
        completed: __p('task-state', 'Completed'),
    };
    const taskAction = (task: ProjectsFoundTaskOutput): IPaletteAction => {
        const state = taskState(task);
        return {
            excerpt: task.excerpt || undefined,
            icon: SquareCheckBig,
            id: task.id,
            label: task.name,
            marker: state ? taskStates[state] : undefined,
            meta: `#${task.number} · ${task.project.name}`,
            run: go(taskPath(task.project.slug, task.number)),
        };
    };

    // --- The groups shown -----------------------------------------------

    let groups: ICommandPaletteGroup[];
    let context: null | string = null;
    if (inLevel) {
        const level = scope[scope.length - 1]!;
        groups = [
            group(
                'level',
                level.label,
                filterActions(level.actions, query.trim()),
            ),
        ];
    } else if (parsed.mode === 'actions') {
        context = pageActions ? __('On %s', pageActions.context) : null;
        groups = [
            ...(pageActions
                ? [
                      group(
                          'page',
                          __('On this page'),
                          filterActions(pageActions.actions, parsed.text),
                      ),
                  ]
                : []),
            group(
                'create',
                __('Create'),
                filterActions(createActions, parsed.text),
            ),
            group('app', __('App'), filterActions(appActions, parsed.text)),
        ];
    } else if (parsed.mode === 'people') {
        groups = chatsOn
            ? [
                  group(
                      'people',
                      __('People'),
                      found.members
                          .filter((m) => m.user_id !== user?.id)
                          .map(personAction),
                  ),
              ]
            : [];
    } else if (parsed.mode === 'task') {
        groups = [
            group('tasks', __('Tasks'), [
                ...found.tasks.map(taskAction),
                // Nothing typed yet: the tasks opened lately.
                ...(parsed.text
                    ? []
                    : recent
                          .filter((r) => r.kind === 'task')
                          .map((r) => ({
                              icon: SquareCheckBig,
                              id: r.id,
                              label: r.label,
                              meta: r.meta,
                              run: go(r.href),
                          }))),
            ]),
        ];
    } else if (!parsed.text) {
        groups = [
            group(
                'recent',
                __('Recent'),
                recentShown.map((r) => ({
                    icon: RECENT_ICONS[r.kind],
                    id: `${r.kind}:${r.id}`,
                    label: r.label,
                    meta: r.meta,
                    run: go(r.href),
                })),
            ),
            group(
                'suggestions',
                __('Suggestions'),
                readOnly ? [] : [createTask, createPage],
            ),
            group('goto', __('Go to'), goTo),
        ];
    } else {
        const text = parsed.text;
        // Every place the rail leads to, but the projects (their own
        // group).
        // Their module beside them: a project's calendar is not the
        // project.
        const places = goTo.flatMap((m) =>
            m.id === 'projects'
                ? [m]
                : [
                      m,
                      ...(m.children?.() ?? []).map((c) => ({
                          ...c,
                          meta: c.meta ? `${m.label} · ${c.meta}` : m.label,
                      })),
                  ],
        );
        groups = [
            group(
                'projects',
                __p('navigation-workspace', 'Projects'),
                filterActions(projects.map(projectAction), text).slice(
                    0,
                    MATCH_LIMIT,
                ),
            ),
            group(
                'project-groups',
                __('Project groups'),
                filterActions(projectGroups.map(groupAction), text).slice(
                    0,
                    MATCH_LIMIT,
                ),
            ),
            group(
                'goto',
                __('Go to'),
                filterActions(places, text).slice(0, MATCH_LIMIT),
            ),
            group('tasks', __('Tasks'), found.tasks.map(taskAction)),
            group(
                'pages',
                __('Pages'),
                found.documents
                    .filter((d) => d.profile === 'page')
                    .map((d) => ({
                        icon: FileText,
                        id: d.id,
                        label: d.name || __('Untitled'),
                        run: go(documentPath(d.id)),
                    })),
            ),
            group(
                'messages',
                __('Messages'),
                found.messages.map((m) => {
                    const root = m.thread_root;
                    const where = chats.get(m.chat);
                    return {
                        icon: MessageSquare,
                        id: m.id,
                        label: (m.body ?? '').replace(/\s+/g, ' ').trim(),
                        meta: where ? chatName(where) : undefined,
                        run: go(
                            root
                                ? `/chats/${m.chat}?message=${root}&thread=${root}`
                                : `/chats/${m.chat}?message=${m.id}`,
                        ),
                    };
                }),
            ),
            group(
                'actions',
                __('Actions'),
                filterActions(
                    [
                        ...(pageActions?.actions ?? []),
                        ...createActions,
                        ...appActions,
                    ],
                    text,
                ).slice(0, MATCH_LIMIT),
            ),
            // Always a way further: the full search pages.
            group('more', __('Search further'), [
                {
                    icon: Search,
                    id: 'documents',
                    label: __('Search “%s” in the documents', text),
                    run: go(`/docs/search?q=${encodeURIComponent(text)}`),
                },
                ...(chatsOn
                    ? [
                          {
                              icon: MessageSquare,
                              id: 'messages',
                              label: __('Search “%s” in the messages', text),
                              run: go(
                                  `/chats/search?q=${encodeURIComponent(text)}`,
                              ),
                          },
                      ]
                    : []),
            ]),
        ];
    }
    // A search that failed says so, rather than "Nothing found".
    if (failed && !context) {
        context = __('Part of the search failed. Try again in a moment.');
    }

    const context_ = React.useMemo<IPaletteContext>(
        () => ({ open: openPalette, setPageActions }),
        [openPalette, setPageActions],
    );

    const element = (
        <>
            <CommandPalette
                context={context}
                groups={groups}
                loading={loading}
                open={open}
                query={query}
                scope={scope.map((l) => l.label)}
                onBack={() => setScope((s) => s.slice(0, -1))}
                onOpenChange={setOpen}
                onQueryChange={setQuery}
            />
            <KeyboardShortcuts
                open={shortcutsOpen}
                onOpenChange={setShortcutsOpen}
            />
            {newPage && (
                <NewPageDialog
                    parent={null}
                    onCreated={() => undefined}
                    onOpenChange={setNewPage}
                />
            )}
        </>
    );

    return {
        context: context_,
        element,
        onModuleSelect,
        onSearch: () => openPalette(),
    };
}
