import * as React from 'react';
import { useNavigate } from 'react-router';

import { useCompactPage } from '@busypeople/app/layouts/use-compact-page';
import { NewPageDialog } from '@busypeople/app/pages/workspace/docs/templates';
import {
    MyTasksCard,
    NeedsYou,
    RecentPagesCard,
    RemindersCard,
    UnreadChatsCard,
} from '@busypeople/app/pages/workspace/home/blocks';
import { TodayCard } from '@busypeople/app/pages/workspace/home/today-card';
import { useGreeting } from '@busypeople/app/pages/workspace/home/use-greeting';
import { newEventHref } from '@busypeople/lib/calendars/new-event';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useWorkspaceState from '@busypeople/ui/hooks/workspace/use-state';
import { cn } from '@busypeople/ui/lib/utils';

import {
    CalendarPlus,
    FilePlus,
    ListChecks,
    ListPlus,
    RotateCcw,
} from 'lucide-react';
import { DateTime } from 'luxon';

/**
 * Home, day to day: what needs the user, their day, their tasks, unread
 * chats, pages to get back to and reminders. `onSetup` brings back the
 * setup they hid, when it's not done; `onRedo` starts it over once done.
 */
export function Today({
    onRedo,
    onSetup,
}: {
    /** Starts the setup over (once completed). */
    onRedo?: () => void;
    /** Brings back the setup the user hid. */
    onSetup?: () => void;
}) {
    const { __ } = useI18N();
    const navigate = useNavigate();
    const { hello, today } = useGreeting();
    const [newPage, setNewPage] = React.useState(false);
    // A read-only workspace: nothing to start (pages, events, tasks).
    const { readOnly } = useWorkspaceState();
    useCompactPage({
        actions: readOnly
            ? []
            : [
                  ...(onSetup
                      ? [
                            {
                                className: cn(
                                    'bg-transparent',
                                    'text-foreground',
                                ),
                                icon: ListChecks,
                                label: __('Finish setting up'),
                                onClick: onSetup,
                            },
                        ]
                      : []),
                  ...(onRedo
                      ? [
                            {
                                className: cn(
                                    'bg-transparent',
                                    'text-foreground',
                                ),
                                icon: RotateCcw,
                                label: __('Restart setup'),
                                onClick: onRedo,
                            },
                        ]
                      : []),
                  // Starts the page right away (its name, a template).
                  {
                      icon: FilePlus,
                      label: __('New page'),
                      onClick: () => setNewPage(true),
                  },
                  // Its dialog opens on the user's calendar, at the next
                  // full hour when clicked (Home may stay open for long).
                  {
                      icon: CalendarPlus,
                      label: __('New event'),
                      onClick: () => {
                          const start = DateTime.now()
                              .plus({ hours: 1 })
                              .startOf('hour');
                          void navigate(
                              newEventHref(start, start.plus({ hours: 1 })),
                          );
                      },
                  },
                  { href: '/projects', icon: ListPlus, label: __('New task') },
              ],
        description: today,
        title: hello,
    });
    return (
        <div className={cn('flex', 'flex-col', 'gap-6')}>
            <NeedsYou />
            <div className={cn('gap-4', 'grid', 'lg:grid-cols-3')}>
                <TodayCard />
                <MyTasksCard />
                <UnreadChatsCard />
            </div>
            <div className={cn('gap-4', 'grid', 'lg:grid-cols-2')}>
                <RecentPagesCard />
                <RemindersCard />
            </div>
            {newPage && (
                <NewPageDialog
                    parent={null}
                    onCreated={() => undefined}
                    onOpenChange={setNewPage}
                />
            )}
        </div>
    );
}
