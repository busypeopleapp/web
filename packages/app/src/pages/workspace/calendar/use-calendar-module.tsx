import * as React from 'react';
import { useLocation, useNavigate } from 'react-router';

import {
    CalendarDialog,
    type CalendarTarget,
} from '@busypeople/app/pages/workspace/calendar/calendar-dialog';
import {
    ConnectDialog,
    type IConnectTarget,
} from '@busypeople/app/pages/workspace/calendar/connect-dialog';
import { canExport } from '@busypeople/app/pages/workspace/calendar/feed';
import { foldCalendars } from '@busypeople/app/pages/workspace/calendar/fold';
import { MemberCalendarDialog } from '@busypeople/app/pages/workspace/calendar/member-calendar-dialog';
import {
    loadRecentCalendars,
    useShownProjects,
} from '@busypeople/app/pages/workspace/calendar/shown-projects';
import { useCalendarNames } from '@busypeople/app/pages/workspace/calendar/use-calendar-names';
import { useEventPeek } from '@busypeople/app/pages/workspace/calendar/use-event-peek';
import { usePendingInvitations } from '@busypeople/app/pages/workspace/calendar/use-pending-invitations';
import { useSubscription } from '@busypeople/app/pages/workspace/calendar/use-subscription';
import { formatUnread } from '@busypeople/lib/chats/unread';
import { describeError } from '@busypeople/lib/error/describe';
import { getServiceError } from '@busypeople/lib/error/service.error';
import type { CalendarsCalendarOutput as Calendar } from '@busypeople/server/client/api';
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
import { ColorPicker } from '@busypeople/ui/components/color-picker';
import {
    Dialog,
    DialogContent,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@busypeople/ui/components/dialog';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAuth from '@busypeople/ui/hooks/auth/use';
import useCalendars from '@busypeople/ui/hooks/calendars/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import useWorkspaceState from '@busypeople/ui/hooks/workspace/use-state';
import type { INavItem, INavModule } from '@busypeople/ui/layout/dashboard';
import { cn } from '@busypeople/ui/lib/utils';

import {
    CalendarDays,
    ChevronDown,
    ChevronUp,
    CalendarRange,
    FolderKanban,
    House,
    Lock,
    Plus,
    Search,
    Smartphone,
    UserPlus,
} from 'lucide-react';

/**
 * The Calendar module of the rail, when calendars are on: the user's
 * calendars (theirs, the workspace's, other members' they added), each a
 * link to its page (at the same view and day) with its actions in a menu,
 * then the projects whose items to show. Also returns its dialogs.
 */
export function useCalendarModule({
    isWorkspaceAdmin,
    projects,
}: {
    isWorkspaceAdmin: boolean;
    projects: { id: string; name: string }[];
}): { dialogs: React.ReactNode; module: INavModule | null } {
    const { __, __n, __p } = useI18N();
    const { calendars, enabled, refresh } = useCalendars();
    const { pending } = usePendingInvitations();
    // An event's dialog over any page (a calendar notification's link).
    const eventPeek = useEventPeek();
    const { calendars: api } = useAPI();
    const { workspace } = useWorkspace();
    // A read-only workspace: calendars opened and added to apps, not
    // created, changed, subscribed to or deleted.
    const { readOnly } = useWorkspaceState();
    const { user } = useAuth();
    const { getLogger } = useLogger();
    const [shownProjects, toggleProject] = useShownProjects();
    // Switching calendars keeps the view and the day of the path.
    const { pathname } = useLocation();
    const period = /^\/calendar\/[^/]+(\/(days|weeks|months)\/[^/]+)$/.exec(
        pathname,
    )?.[1];
    const suffix = period ?? '';
    const [editing, setEditing] = React.useState<CalendarTarget | null>(null);
    const [adding, setAdding] = React.useState(false);
    const [deleting, setDeleting] = React.useState<Calendar | null>(null);
    const [coloring, setColoring] = React.useState<Calendar | null>(null);
    const [color, setColor] = React.useState('');
    const [error, setError] = React.useState<null | string>(null);
    const [connecting, setConnecting] = React.useState<IConnectTarget | null>(
        null,
    );
    const workspaceId = workspace?.id ?? '';
    const me = user?.id;
    const { nameOf, ownerName } = useCalendarNames(calendars);
    const subscription = useSubscription({
        onChanged: () => undefined,
        onError: setError,
    });

    const navigate = useNavigate();
    // Gone from the list: its page leads back to the home.
    const leave = (id: string) => {
        if (pathname === `/calendar/${id}`) void navigate('/calendar/home');
    };
    const act = (action: Promise<unknown>, what: string, done?: () => void) =>
        action.then(
            () => {
                refresh();
                done?.();
            },
            (err: unknown) => {
                getLogger(
                    '@busypeople/app/pages/workspace/calendar:module',
                ).debug(what, describeError(err));
                setError(
                    getServiceError(err)?.message ??
                        __('The change could not be made.'),
                );
            },
        );

    const item = (c: Calendar): INavItem => {
        const mine = c.kind === 'personal' && c.owner === me;
        const menu: NonNullable<INavItem['menu']> = [];
        if (readOnly) {
            // Read-only: only added to a calendar app, below.
        } else if (c.can_manage) {
            menu.push({
                label: __('Settings'),
                onSelect: () => setEditing({ calendar: c, kind: 'edit' }),
            });
        } else {
            menu.push({
                label: __('My colour'),
                onSelect: () => {
                    setColor(c.pref_color ?? '');
                    setColoring(c);
                },
            });
        }
        if (canExport(c, me)) {
            menu.push({
                label: __('Add to a calendar app'),
                onSelect: () =>
                    setConnecting({
                        calendar: {
                            id: c.id,
                            kind: 'calendar',
                            name: nameOf(c),
                        },
                        tab: 'link',
                    }),
            });
        }
        // Not their own: subscribed to, or (admins) managed only.
        if (!mine && !readOnly) {
            menu.push(
                c.subscribed
                    ? {
                          destructive: true,
                          label: __('Unsubscribe'),
                          onSelect: () =>
                              subscription.unsubscribe({
                                  id: c.id,
                                  name: nameOf(c),
                              }),
                      }
                    : {
                          label: __('Subscribe'),
                          onSelect: () => void subscription.subscribe(c.id),
                      },
            );
        }
        if (c.can_manage && !c.default && !readOnly) {
            menu.push({
                destructive: true,
                label: __('Delete'),
                onSelect: () => setDeleting(c),
            });
        }
        return {
            activePrefix: `/calendar/${c.id}`,
            color: c.pref_color || c.color || undefined,
            href: `/calendar/${c.id}${suffix}`,
            icon: c.access === 'busy' ? Lock : CalendarDays,
            key: c.id,
            label:
                !mine && c.kind === 'personal' && c.name
                    ? __('%s (%s)', c.name, ownerName(c))
                    : nameOf(c),
            menu: menu.length ? menu : undefined,
        };
    };

    // The default one first.
    const mine = calendars
        .filter((c) => c.kind === 'personal' && c.owner === me)
        .sort((a, b) => Number(b.default) - Number(a.default));
    const shared = calendars.filter((c) => c.kind === 'shared');
    // Past five, those opened least lately on this browser fold.
    const [sharedUnfolded, setSharedUnfolded] = React.useState(false);
    const openId = /^\/calendar\/([^/]+)/.exec(pathname)?.[1];
    const sharedFold = foldCalendars(
        shared,
        workspaceId ? loadRecentCalendars(workspaceId) : [],
        openId,
    );
    const others = calendars.filter(
        (c) => c.kind === 'personal' && c.owner !== me,
    );

    // Invitations waiting for an answer: a dot on the rail icon, their
    // count on Home (where they're answered).
    const waiting = pending.length;

    // Projects of the list shown in the calendar.
    const shownCount = projects.filter((p) =>
        shownProjects.includes(p.id),
    ).length;

    const module: INavModule | null = enabled
        ? {
              activePrefix: '/calendar',
              dot: waiting > 0,
              // The calendar seen last, else the home (`/calendar` decides).
              href: '/calendar',
              icon: CalendarRange,
              id: 'calendar',
              label: __p('navigation', 'Calendar'),
              sections: [
                  {
                      items: [
                          {
                              badge: waiting
                                  ? formatUnread(waiting)
                                  : undefined,
                              badgeLabel: waiting
                                  ? __n(
                                        '%d invitation waiting for your answer',
                                        '%d invitations waiting for your answer',
                                        waiting,
                                        waiting,
                                    )
                                  : undefined,
                              href: '/calendar/home',
                              icon: House,
                              key: 'home',
                              label: __p('navigation-calendar', 'Home'),
                          },
                          {
                              icon: Smartphone,
                              key: 'connect',
                              label: __('Connect a calendar app'),
                              onClick: () => setConnecting({ tab: 'caldav' }),
                          },
                      ],
                  },
                  {
                      items: [
                          ...mine.map(item),
                          ...(readOnly
                              ? []
                              : [
                                    {
                                        icon: Plus,
                                        key: 'new-calendar',
                                        label: __('New calendar'),
                                        onClick: () =>
                                            setEditing({
                                                kind: 'new',
                                                shared: false,
                                            }),
                                    },
                                ]),
                      ],
                      title: __p('navigation-calendar', 'My calendars'),
                  },
                  {
                      items: [
                          ...sharedFold.shown.map(item),
                          ...(sharedUnfolded
                              ? sharedFold.folded.map(item)
                              : []),
                          ...(sharedFold.folded.length > 0
                              ? [
                                    {
                                        icon: sharedUnfolded
                                            ? ChevronUp
                                            : ChevronDown,
                                        key: 'shared-fold',
                                        label: sharedUnfolded
                                            ? __('Show less')
                                            : __n(
                                                  'Show %d more',
                                                  'Show %d more',
                                                  sharedFold.folded.length,
                                                  sharedFold.folded.length,
                                              ),
                                        onClick: () =>
                                            setSharedUnfolded((u) => !u),
                                    },
                                ]
                              : []),
                          {
                              href: '/calendar/shared',
                              icon: Search,
                              key: 'browse-shared',
                              label: __('Browse shared calendars'),
                          },
                          ...(isWorkspaceAdmin && !readOnly
                              ? [
                                    {
                                        icon: Plus,
                                        key: 'new-shared',
                                        label: __('New shared calendar'),
                                        onClick: () =>
                                            setEditing({
                                                kind: 'new',
                                                shared: true,
                                            }),
                                    },
                                ]
                              : []),
                      ],
                      title: __p('navigation-calendar', 'Shared'),
                  },
                  {
                      items: [
                          ...others.map(item),
                          ...(readOnly
                              ? []
                              : [
                                    {
                                        icon: UserPlus,
                                        key: 'add-member',
                                        label: __('Add a member’s calendar'),
                                        onClick: () => setAdding(true),
                                    },
                                ]),
                      ],
                      title: __p('navigation-calendar', 'Other people'),
                  },
                  ...(projects.length
                      ? [
                            {
                                collapsible: true,
                                // How many are shown now, at a glance.
                                count: shownCount
                                    ? {
                                          label: __n(
                                              '%d project shown in the calendar',
                                              '%d projects shown in the calendar',
                                              shownCount,
                                              shownCount,
                                          ),
                                          value: shownCount,
                                      }
                                    : undefined,
                                description: __(
                                    'Show their tasks’ due dates, sprints and milestones in your calendar.',
                                ),
                                items: projects.map((p) => ({
                                    icon: FolderKanban,
                                    key: `project:${p.id}`,
                                    label: p.name,
                                    menu: [
                                        {
                                            label: __('Add to a calendar app'),
                                            onSelect: () =>
                                                setConnecting({
                                                    calendar: {
                                                        id: p.id,
                                                        kind: 'project',
                                                        name: p.name,
                                                    },
                                                    tab: 'link',
                                                }),
                                        },
                                    ],
                                    onClick: () => toggleProject(p.id),
                                    pressed: shownProjects.includes(p.id),
                                })),
                                title: __p('navigation-calendar', 'Projects'),
                            },
                        ]
                      : []),
              ],
          }
        : null;

    const dialogs = enabled ? (
        <>
            {eventPeek}
            {subscription.dialog}
            <ConnectDialog
                target={connecting}
                onOpenChange={(o) => !o && setConnecting(null)}
            />
            <CalendarDialog
                target={editing}
                onOpenChange={(o) => !o && setEditing(null)}
                onSaved={refresh}
            />
            <MemberCalendarDialog
                listed={new Set(calendars.map((c) => c.id))}
                open={adding}
                onOpenChange={setAdding}
                onSaved={refresh}
            />
            <AlertDialog
                open={!!deleting}
                onOpenChange={(o) => !o && setDeleting(null)}
            >
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>
                            {__(
                                'Delete “%s”?',
                                deleting ? nameOf(deleting) : '',
                            )}
                        </AlertDialogTitle>
                        <AlertDialogDescription>
                            {__(
                                'The calendar and all its events are deleted, for everyone.',
                            )}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>{__('Cancel')}</AlertDialogCancel>
                        <AlertDialogAction
                            className={cn('bg-destructive', 'text-white')}
                            onClick={() =>
                                deleting &&
                                void act(
                                    api.calendarsIdDelete(
                                        workspaceId,
                                        deleting.id,
                                    ),
                                    'could not delete a calendar',
                                    () => leave(deleting.id),
                                )
                            }
                        >
                            {__('Delete')}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
            <Dialog
                open={!!coloring}
                onOpenChange={(o) => !o && setColoring(null)}
            >
                <DialogContent className={cn('sm:max-w-sm')}>
                    <DialogHeader>
                        <DialogTitle>
                            {__('My colour for this calendar')}
                        </DialogTitle>
                    </DialogHeader>
                    <ColorPicker
                        placeholder={__('Its own colour')}
                        value={color}
                        onValueChange={setColor}
                    />
                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => setColoring(null)}
                        >
                            {__('Cancel')}
                        </Button>
                        <Button
                            type="button"
                            onClick={() => {
                                if (coloring) {
                                    void act(
                                        api.calendarsIdPrefsPut(
                                            workspaceId,
                                            coloring.id,
                                            {
                                                color,
                                                hidden: coloring.hidden,
                                            },
                                        ),
                                        'could not set a calendar colour',
                                    );
                                }
                                setColoring(null);
                            }}
                        >
                            {__('Save')}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
            <AlertDialog
                open={!!error}
                onOpenChange={(o) => !o && setError(null)}
            >
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>{__('Calendars')}</AlertDialogTitle>
                        <AlertDialogDescription>{error}</AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogAction>{__('OK')}</AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </>
    ) : null;

    return { dialogs, module };
}
