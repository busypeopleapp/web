import React from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router';

import { LogOutDialog } from '@busypeople/app/layouts/log-out-dialog';
import {
    type IMyProjects,
    MyProjectsContext,
} from '@busypeople/app/layouts/my-projects-context';
import { PaletteContext } from '@busypeople/app/layouts/palette/context';
import { usePaletteHost } from '@busypeople/app/layouts/palette/use-palette-host';
import { ReadOnlyBanner } from '@busypeople/app/layouts/read-only-banner';
import { RouterLink } from '@busypeople/app/layouts/router-link';
import { useOverdueReminders } from '@busypeople/app/layouts/use-overdue-reminders';
import { useStatusSection } from '@busypeople/app/layouts/use-status-section';
import { useUpdateNotice } from '@busypeople/app/layouts/use-update-notice';
import { useIsWorkspaceAdmin } from '@busypeople/app/layouts/use-workspace-admin';
import { eventPath } from '@busypeople/app/pages/workspace/calendar/paths';
import { useCalendarModule } from '@busypeople/app/pages/workspace/calendar/use-calendar-module';
import { CallLayer } from '@busypeople/app/pages/workspace/chats/call-layer';
import { useChatNames } from '@busypeople/app/pages/workspace/chats/use-chat-names';
import { useChatsModule } from '@busypeople/app/pages/workspace/chats/use-chats-module';
import {
    documentPath,
    folderPath,
} from '@busypeople/app/pages/workspace/docs/use-docs';
import { groupPath } from '@busypeople/app/pages/workspace/project-groups/group-context';
import { useCreatableGroups } from '@busypeople/app/pages/workspace/project-groups/use-creatable-groups';
import {
    projectPath,
    taskShortPath,
    useProjectHref,
} from '@busypeople/app/pages/workspace/projects/project-tab';
import usePlatform from '@busypeople/app/platform/use';
import { describeError } from '@busypeople/lib/error/describe';
import {
    groupProjects,
    isProjectsFavoritesChanged,
    menuProjects,
    parseProjectsAccessChanged,
    projectsByName,
} from '@busypeople/lib/projects/groups';
import type {
    ProjectsMyProjectOutput,
    ProjectsProjectOutput,
} from '@busypeople/server/client/api';
import { NotificationBell } from '@busypeople/ui/components/notification-bell';
import { SystemNotifications } from '@busypeople/ui/components/system-notifications';
import useAPI from '@busypeople/ui/hooks/api/use';
import useLocaleSync from '@busypeople/ui/hooks/auth/use-locale-sync';
import useTimeZone from '@busypeople/ui/hooks/auth/use-time-zone';
import useUserUpdates from '@busypeople/ui/hooks/auth/use-user-updates';
import CalendarsProvider from '@busypeople/ui/hooks/calendars/provider';
import CallsProvider from '@busypeople/ui/hooks/calls/provider';
import ChatsProvider from '@busypeople/ui/hooks/chats/provider';
import useChats from '@busypeople/ui/hooks/chats/use';
import BackupProvider from '@busypeople/ui/hooks/e2ee-backup/provider';
import E2EEProvider from '@busypeople/ui/hooks/e2ee/provider';
import CustomEmojiProvider from '@busypeople/ui/hooks/emoji/provider';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useWorkspaceMemberUpdates from '@busypeople/ui/hooks/members/use-workspace-member-updates';
import NotificationsProvider from '@busypeople/ui/hooks/notifications/provider';
import useNotifications from '@busypeople/ui/hooks/notifications/use';
import PrivateChatsProvider from '@busypeople/ui/hooks/private-chats/provider';
import RealtimeProvider from '@busypeople/ui/hooks/realtime/provider';
import useRealtime from '@busypeople/ui/hooks/realtime/use';
import type { ReferenceHref } from '@busypeople/ui/hooks/references/context';
import ReferencesProvider from '@busypeople/ui/hooks/references/provider';
import WorkHoursProvider from '@busypeople/ui/hooks/work-hours/provider';
import WorkspaceSettingsProvider from '@busypeople/ui/hooks/workspace-settings/provider';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import useWorkspaceState from '@busypeople/ui/hooks/workspace/use-state';
import useWorkspaceStateSync from '@busypeople/ui/hooks/workspace/use-state-sync';
import type {
    INavItem,
    INavModule,
    INavSection,
} from '@busypeople/ui/layout/dashboard';
import { Dashboard } from '@busypeople/ui/layout/dashboard';
import { getIcon } from '@busypeople/ui/lib/icon';

import {
    Activity,
    Archive,
    BellRing,
    Blocks,
    BookOpen,
    Ellipsis,
    Folder,
    FolderTree,
    Folders,
    Fingerprint,
    Globe,
    Group,
    Home,
    Inbox,
    LayoutDashboard,
    LibraryBig,
    LogOut,
    Plug,
    Plus,
    RotateCcw,
    Rows3,
    Settings,
    ShieldCheck,
    SlidersHorizontal,
    SmilePlus,
    UserRoundPlus,
    UsersRound,
    Video,
    Wrench,
    FolderDown,
    LockKeyhole,
} from 'lucide-react';

const PROJECTS_REFRESH_INTERVAL_MS = 30_000;

/** Where the chip of an item a document refers to leads. */
const referenceHref: ReferenceHref = (kind, id, value) => {
    switch (kind) {
        case 'document': {
            // Descriptions are shown in their task or milestone; comments
            // can't be opened on their own.
            const profile = (value as { profile?: string }).profile;
            if (profile === 'comment') return null;
            return profile && profile !== 'page'
                ? `${documentPath(id)}/open`
                : documentPath(id);
        }
        case 'folder':
            return folderPath(id);
        case 'project': {
            const slug = (value as { slug?: string }).slug;
            return slug ? projectPath(slug) : null;
        }
        case 'task': {
            const number = (value as { number?: number }).number;
            return number ? taskShortPath(number) : null;
        }
        case 'message': {
            // A thread's reply opens in its thread.
            const { chat, thread_root: root } = value as {
                chat?: { id: string };
                thread_root?: null | string;
            };
            if (!chat) return null;
            // No message (a chat's reminder): the chat itself.
            if (!id) return `/chats/${chat.id}`;
            return root
                ? `/chats/${chat.id}?message=${root}&thread=${root}`
                : `/chats/${chat.id}?message=${id}`;
        }
        case 'event': {
            const calendar = (value as { calendar?: null | string }).calendar;
            return calendar ? eventPath(calendar, id) : null;
        }
        default:
            return null;
    }
};
const PROJECTS_VISIBLE_LIMIT = 3;

/** The dashboard itself, inside the providers its menus read. */
const DashboardContent = ({
    isWorkspaceAdmin,
}: {
    isWorkspaceAdmin: boolean;
}) => {
    const { pathname } = useLocation();
    const { unread } = useNotifications();
    const overdue = useOverdueReminders();
    const { __, __p, locale } = useI18N();
    // The user's time zone or language changed in another tab.
    useUserUpdates();
    // Members' names and positions changed elsewhere.
    useWorkspaceMemberUpdates();
    // The language follows the user's, saved on the server.
    useLocaleSync();
    // The unread count on the app's icon, new notifications outside it.
    const { notify, setBadge } = usePlatform();
    // Chats named as their list names them, for their notifications.
    const { chats: chatList } = useChats();
    const chatName = useChatNames([...chatList.values()]);
    const timeZone = useTimeZone();
    const { workspace } = useWorkspace();
    // Project links open the tab last opened for each project.
    const projectHref = useProjectHref();
    const { projects: projectsAPI } = useAPI();
    const chats = useChatsModule();
    const { getLogger } = useLogger();

    const [projects, setProjects] = React.useState<ProjectsMyProjectOutput[]>(
        [],
    );
    // Archived projects, for workspace admins only: in their own section.
    const [archivedProjects, setArchivedProjects] = React.useState<
        ProjectsProjectOutput[]
    >([]);
    // How many in all (the list shows the first ones only).
    const [archivedTotal, setArchivedTotal] = React.useState(0);

    // A project created, archived or unarchived, or the user's access
    // changed (a group's members, a group deleted, a project created in a
    // group), or a project starred in another tab: both lists, read again
    // at once.
    const [projectsRound, setProjectsRound] = React.useState(0);
    // The project pages read and star them too.
    const myProjects = React.useMemo<IMyProjects>(
        () => ({
            projects,
            setFavorite: (id, favorite) => {
                setProjects((list) =>
                    list.map((p) => (p.id === id ? { ...p, favorite } : p)),
                );
                setProjectsRound((r) => r + 1);
            },
        }),
        [projects],
    );
    const { subscribe } = useRealtime();
    const workspaceId = workspace?.id;
    React.useEffect(() => {
        if (!workspaceId) return;
        return subscribe((frame) => {
            if (
                parseProjectsAccessChanged(frame, workspaceId) ||
                isProjectsFavoritesChanged(frame, workspaceId)
            ) {
                setProjectsRound((r) => r + 1);
                return;
            }
            const type = (frame.data as undefined | { type?: string })?.type;
            if (
                frame.type === 'project.event' &&
                frame.workspace === workspaceId &&
                (type === 'project.created' ||
                    type === 'project.deleted' ||
                    type === 'project.archived' ||
                    type === 'project.unarchived' ||
                    // Into another group: another section.
                    type === 'project.moved')
            ) {
                setProjectsRound((r) => r + 1);
            }
        });
    }, [subscribe, workspaceId]);

    React.useEffect(() => {
        if (!workspace) {
            setProjects([]);
            return;
        }
        const controller = new AbortController();
        const fetchProjects = () => {
            projectsAPI
                .projectsMyGet(workspace.id, undefined, {
                    signal: controller.signal,
                })
                .then((res) => {
                    if (!controller.signal.aborted) {
                        setProjects(res.data.list);
                    }
                })
                .catch((err: unknown) => {
                    if (controller.signal.aborted) {
                        return;
                    }
                    getLogger(
                        '@busypeople/app/layouts/dashboard:fetchProjects',
                    ).warn(
                        'failed to load my projects, sidebar list unchanged',
                        {
                            workspaceId: workspace.id,
                            ...describeError(err),
                        },
                    );
                });
        };
        const fetchArchived = () => {
            if (!isWorkspaceAdmin) {
                setArchivedProjects([]);
                setArchivedTotal(0);
                return;
            }
            projectsAPI
                .projectsGet(
                    workspace.id,
                    `items=0-${PROJECTS_VISIBLE_LIMIT - 1}`,
                    undefined,
                    'only',
                    undefined,
                    { signal: controller.signal },
                )
                .then((res) => {
                    if (!controller.signal.aborted) {
                        setArchivedProjects(res.data.list);
                        // `items 0-49/120`: the total after the slash.
                        const range = String(
                            (res.headers as Record<string, unknown>)[
                                'content-range'
                            ] ?? '',
                        );
                        const total = /\/(\d+)\s*$/.exec(range);
                        setArchivedTotal(
                            total ? Number(total[1]) : res.data.list.length,
                        );
                    }
                })
                .catch((err: unknown) => {
                    if (controller.signal.aborted) return;
                    getLogger(
                        '@busypeople/app/layouts/dashboard:fetchArchived',
                    ).warn(
                        'failed to load archived projects, sidebar list unchanged',
                        { workspaceId: workspace.id, ...describeError(err) },
                    );
                });
        };
        const fetchAll = () => {
            fetchProjects();
            fetchArchived();
        };
        fetchAll();
        const interval = window.setInterval(
            fetchAll,
            PROJECTS_REFRESH_INTERVAL_MS,
        );
        return () => {
            controller.abort();
            window.clearInterval(interval);
        };
    }, [
        projectsAPI,
        workspace,
        getLogger,
        isWorkspaceAdmin,
        /* effect dep */ projectsRound,
    ]);

    // The user's projects in the menu: the archived ones are apart (those
    // the archived list names too, should the user's list lag behind).
    const activeProjects = React.useMemo(() => {
        const archived = new Set(archivedProjects.map((p) => p.id));
        return projects.filter((p) => !p.archived_at && !archived.has(p.id));
    }, [archivedProjects, projects]);

    // The menu's projects: the favorites and the latest active ones of each
    // group, then those in no group.
    const grouped = React.useMemo(() => {
        const { groups, ungrouped } = groupProjects(
            activeProjects,
            locale.luxonCode,
        );
        return {
            groups: groups.map(({ group, projects: list }) => ({
                group,
                ...menuProjects(list, PROJECTS_VISIBLE_LIMIT),
            })),
            ungrouped: menuProjects(ungrouped, PROJECTS_VISIBLE_LIMIT).projects,
        };
    }, [activeProjects, locale.luxonCode]);

    // The palette lists them by name.
    const namedProjects = React.useMemo(
        () => projectsByName(activeProjects, locale.luxonCode),
        [activeProjects, locale.luxonCode],
    );

    // Link of each project in the menu, on the tab last opened for it. Read
    // on every render (a local storage read): changing a project tab
    // navigates, which re-renders this layout, and the changed links rebuild
    // the menu.
    const projectLinks = [
        ...grouped.groups.flatMap((g) => g.projects),
        ...grouped.ungrouped,
    ]
        .map((project) => `${project.id} ${projectHref(project)}`)
        .join('\n');

    const chatsModule = chats.module;
    // A workspace admin by membership only (instance admins aren't): who
    // makes projects, and the server's rule for calendars.
    const memberAdmin = useIsWorkspaceAdmin({ instanceAdmins: false });
    // A read-only workspace: no project created.
    const { readOnly } = useWorkspaceState();
    // Projects: workspace admins anywhere, group admins in their groups.
    const creatable = useCreatableGroups();
    const canCreateProject =
        !readOnly && (memberAdmin || creatable.groups.length > 0);
    // Project groups: workspace admins only.
    const canCreateProjectGroup = memberAdmin && !readOnly;
    const calendar = useCalendarModule({
        isWorkspaceAdmin: memberAdmin,
        projects,
    });
    const calendarModule = calendar.module;
    const navModules = React.useMemo<INavModule[]>(() => {
        const links = new Map(
            projectLinks
                .split('\n')
                .filter(Boolean)
                .map((line) => {
                    const space = line.indexOf(' ');
                    return [line.slice(0, space), line.slice(space + 1)];
                }),
        );
        const projectItem = (project: ProjectsProjectOutput): INavItem => ({
            // Highlighted on every page of the project, whatever the tab.
            activePrefix: projectPath(project.slug),
            href: links.get(project.id) ?? projectPath(project.slug),
            icon: getIcon({ default: Folder, lucide: project.lucide_icon }),
            label: project.name,
        });
        // A section per group: a private group the user can't see has no
        // page, so no link to the rest of its projects.
        const groupSections: INavSection[] = grouped.groups.map(
            ({ group, more, projects: list }) => ({
                items: [
                    ...list.map(projectItem),
                    ...(more && group.visible && group.slug
                        ? [
                              {
                                  href: groupPath(group.slug),
                                  icon: Ellipsis,
                                  label: __p(
                                      'navigation-workspace',
                                      'More in this group',
                                  ),
                              },
                          ]
                        : []),
                ],
                title: group.name,
                // A private group the user can't see has no page.
                ...(group.visible && group.slug
                    ? { titleHref: groupPath(group.slug) }
                    : {}),
            }),
        );
        const projectItems: INavItem[] = grouped.ungrouped.map(projectItem);
        projectItems.push({
            href: '/projects',
            icon: Rows3,
            label: __p('navigation-workspace', 'All projects'),
        });
        projectItems.push({
            activePrefix: '/project-groups',
            href: '/project-groups',
            icon: FolderTree,
            label: __p('navigation-workspace', 'Project groups'),
        });
        if (canCreateProject) {
            projectItems.push({
                href: '/new/project',
                icon: Plus,
                label: __p('navigation-workspace', 'Create project'),
            });
        }

        const projectsModule: INavModule | null =
            activeProjects.length === 0 &&
            !isWorkspaceAdmin &&
            !canCreateProject
                ? null
                : {
                      icon: Folders,
                      id: 'projects',
                      label: __p('navigation-workspace', 'Projects'),
                      sections: [
                          ...groupSections,
                          {
                              items: projectItems,
                              // Under the groups: the projects in none.
                              title:
                                  groupSections.length > 0
                                      ? __p(
                                            'navigation-workspace',
                                            'Other projects',
                                        )
                                      : __p(
                                            'navigation-workspace',
                                            'My Projects',
                                        ),
                          },
                          // Folded until opened: read-only projects.
                          ...(archivedProjects.length > 0
                              ? [
                                    {
                                        collapsible: true,
                                        items: archivedProjects.map(
                                            (project) => ({
                                                activePrefix: projectPath(
                                                    project.slug,
                                                ),
                                                href: projectPath(project.slug),
                                                icon: Archive,
                                                label: project.name,
                                            }),
                                        ),
                                        title: __p(
                                            'navigation-workspace',
                                            'Archived (%s)',
                                            archivedTotal,
                                        ),
                                    },
                                ]
                              : []),
                      ],
                  };

        return [
            {
                icon: LayoutDashboard,
                id: 'overview',
                label: __p('navigation', 'Overview'),
                sections: [
                    {
                        items: [
                            {
                                href: '/',
                                icon: Home,
                                label: __p('navigation', 'Home'),
                            },
                            {
                                href: '/pulse',
                                icon: Activity,
                                label: __p('navigation', 'Pulse'),
                            },
                            {
                                activePrefix: '/notifications',
                                badge: unread > 0 ? String(unread) : undefined,
                                href: '/notifications',
                                icon: Inbox,
                                label: __p('navigation', 'Inbox'),
                            },
                            {
                                badge:
                                    overdue > 0 ? String(overdue) : undefined,
                                href: '/reminders',
                                icon: BellRing,
                                label: __p('navigation', 'My reminders'),
                            },
                        ],
                        title: __p('navigation', 'Overview'),
                    },
                ],
            },
            ...(projectsModule ? [projectsModule] : []),
            {
                activePrefix: '/docs',
                href: '/docs',
                icon: LibraryBig,
                id: 'documents',
                label: __p('navigation-workspace', 'Documents'),
                // The tree, from the documents area (its layout).
                sections: [],
                slot: true,
            },
            ...(chatsModule ? [chatsModule] : []),
            ...(calendarModule ? [calendarModule] : []),
        ];
    }, [
        __p,
        activeProjects,
        archivedProjects,
        archivedTotal,
        calendarModule,
        canCreateProject,
        chatsModule,
        grouped,
        isWorkspaceAdmin,
        projectLinks,
        unread,
        overdue,
    ]);

    const [loggingOut, setLoggingOut] = React.useState(false);
    const status = useStatusSection();
    // A new version deployed: by the settings, or a toast on a phone.
    const update = useUpdateNotice();

    // Preferences, the user's status and log out, in their own menu at the
    // bottom of the rail.
    const settings: INavModule = {
        icon: Settings,
        id: 'settings',
        label: __p('navigation', 'Settings'),
        sections: [
            {
                items: [
                    {
                        href: '/preferences',
                        icon: SlidersHorizontal,
                        label: __p('navigation-utilities', 'Preferences'),
                    },
                    {
                        href: '/preferences/security',
                        icon: LockKeyhole,
                        label: __p('navigation-settings', 'Security'),
                    },
                    {
                        href: '/preferences/encryption',
                        icon: ShieldCheck,
                        label: __p('navigation-settings', 'Encryption'),
                    },
                    {
                        href: '/preferences/calls',
                        icon: Video,
                        label: __p('navigation-settings', 'Calls'),
                    },
                    {
                        href: '/exports',
                        icon: FolderDown,
                        label: __p('navigation-settings', 'My exports'),
                    },
                    {
                        href: '/preferences/connected-apps',
                        icon: Plug,
                        label: __p('navigation-settings', 'Connected apps'),
                    },
                    {
                        // Home starts it over, and shows it.
                        href: '/?restart-setup',
                        icon: RotateCcw,
                        label: __('Restart setup'),
                    },
                ],
                title: __p('navigation-settings', 'Account'),
            },
            {
                items: [
                    {
                        href: '/workspace/emoji',
                        icon: SmilePlus,
                        label: __p('navigation-settings', 'Custom emoji'),
                    },
                ],
                title: __p('navigation-settings', 'Workspace'),
            },
            ...(status ? [status] : []),
            {
                items: [
                    {
                        icon: LogOut,
                        label: __('Log out'),
                        // Asks first (LogOutDialog).
                        onClick: () => setLoggingOut(true),
                    },
                ],
            },
        ],
    };

    // A workspace admin's tools (the server's rule: by membership), pinned
    // above the settings.
    const tools: INavModule | undefined = memberAdmin
        ? {
              icon: Wrench,
              id: 'workspace-admin',
              label: __p('navigation', 'Workspace'),
              sections: [
                  {
                      items: [
                          {
                              activePrefix: '/workspace/settings',
                              href: '/workspace/settings',
                              icon: SlidersHorizontal,
                              label: __p(
                                  'navigation-workspace-admin',
                                  'Settings',
                              ),
                          },
                          {
                              activePrefix: '/workspace/members',
                              href: '/workspace/members',
                              icon: UsersRound,
                              label: __p(
                                  'navigation-workspace-admin',
                                  'Members',
                              ),
                          },
                          {
                              activePrefix: '/workspace/guests',
                              href: '/workspace/guests',
                              icon: UserRoundPlus,
                              label: __p(
                                  'navigation-workspace-admin',
                                  'External people',
                              ),
                          },
                          {
                              activePrefix: '/workspace/groups',
                              href: '/workspace/groups',
                              icon: Group,
                              label: __p(
                                  'navigation-workspace-admin',
                                  'Groups',
                              ),
                          },
                          {
                              activePrefix: '/workspace/integrations',
                              href: '/workspace/integrations',
                              icon: Blocks,
                              label: __p(
                                  'navigation-workspace-admin',
                                  'Integrations',
                              ),
                          },
                          {
                              activePrefix: '/workspace/start-here',
                              href: '/workspace/start-here',
                              icon: BookOpen,
                              label: __p(
                                  'navigation-workspace-admin',
                                  'Pages to read first',
                              ),
                          },
                      ],
                      title: __p('navigation-workspace-admin', 'Workspace'),
                  },
                  {
                      items: [
                          {
                              activePrefix: '/workspace/domains',
                              href: '/workspace/domains',
                              icon: Globe,
                              label: __p(
                                  'navigation-workspace-admin',
                                  'Domains',
                              ),
                          },
                          {
                              activePrefix: '/workspace/identity-providers',
                              href: '/workspace/identity-providers',
                              icon: Fingerprint,
                              label: __p(
                                  'navigation-workspace-admin',
                                  'Identity providers',
                              ),
                          },
                      ],
                      title: __p('navigation-workspace-admin', 'Sign-in'),
                  },
              ],
          }
        : undefined;

    // The workspace's state follows the admins' changes, without a reload.
    useWorkspaceStateSync();

    // The command palette (⌘K): every module, the tools and settings too.
    const palette = usePaletteHost({
        canCreateProject,
        canCreateProjectGroup,
        modules: [...navModules, ...(tools ? [tools] : []), settings],
        projects: namedProjects,
    });

    return (
        <PaletteContext.Provider value={palette.context}>
            <Dashboard
                currentLocation={pathname}
                linkComponent={RouterLink}
                modules={navModules}
                rail={
                    <>
                        {update}
                        <NotificationBell inboxHref="/notifications" />
                    </>
                }
                settings={settings}
                titleTrail={workspace?.name ? [workspace.name] : undefined}
                tools={tools}
                onModuleSelect={palette.onModuleSelect}
                onSearch={palette.onSearch}
            >
                <ReadOnlyBanner />
                {/* Dates are built in the user's time zone: rebuilt on change. */}
                <MyProjectsContext.Provider value={myProjects}>
                    <Outlet key={timeZone} />
                </MyProjectsContext.Provider>
            </Dashboard>
            {chats.dialogs}
            {calendar.dialogs}
            <CallLayer />
            <SystemNotifications
                chatName={chatName}
                notify={notify}
                setBadge={setBadge}
            />
            <LogOutDialog open={loggingOut} onOpenChange={setLoggingOut} />
            {palette.element}
        </PaletteContext.Provider>
    );
};

const DashboardLayoutRoute = () => {
    const isWorkspaceAdmin = useIsWorkspaceAdmin();
    // Chats follow the server: a workspace admin by membership only.
    const isChatsAdmin = useIsWorkspaceAdmin({ instanceAdmins: false });
    const navigate = useNavigate();
    const manageEmoji = React.useCallback(
        () => void navigate('/workspace/emoji'),
        [navigate],
    );
    return (
        <RealtimeProvider>
            <CustomEmojiProvider manage={manageEmoji}>
                <E2EEProvider>
                    <WorkspaceSettingsProvider>
                        <WorkHoursProvider>
                            <CalendarsProvider>
                                <ChatsProvider workspaceAdmin={isChatsAdmin}>
                                    <BackupProvider>
                                        <PrivateChatsProvider>
                                            <CallsProvider>
                                                <ReferencesProvider
                                                    href={referenceHref}
                                                    linkComponent={RouterLink}
                                                >
                                                    <NotificationsProvider>
                                                        <DashboardContent
                                                            isWorkspaceAdmin={
                                                                isWorkspaceAdmin
                                                            }
                                                        />
                                                    </NotificationsProvider>
                                                </ReferencesProvider>
                                            </CallsProvider>
                                        </PrivateChatsProvider>
                                    </BackupProvider>
                                </ChatsProvider>
                            </CalendarsProvider>
                        </WorkHoursProvider>
                    </WorkspaceSettingsProvider>
                </E2EEProvider>
            </CustomEmojiProvider>
        </RealtimeProvider>
    );
};

export default DashboardLayoutRoute;
