import { useState } from 'react';
import { Link } from 'react-router';

import { useCompactPage } from '@busypeople/app/layouts/use-compact-page';
import {
    CalendarDialog,
    type CalendarTarget,
} from '@busypeople/app/pages/workspace/calendar/calendar-dialog';
import { useSubscription } from '@busypeople/app/pages/workspace/calendar/use-subscription';
import { Alert, AlertDescription } from '@busypeople/ui/components/alert';
import { Badge } from '@busypeople/ui/components/badge';
import { Button } from '@busypeople/ui/components/button';
import { Input } from '@busypeople/ui/components/input';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQueryPaginated from '@busypeople/ui/hooks/api/use-query-paginated';
import useCalendars from '@busypeople/ui/hooks/calendars/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import useWorkspaceState from '@busypeople/ui/hooks/workspace/use-state';
import { cn } from '@busypeople/ui/lib/utils';

import { CalendarRange, Home } from 'lucide-react';

const PAGE_SIZE = 20;

/**
 * The workspace's shared calendars (meeting rooms…), to find them, preview
 * them and subscribe to those wanted in the list and the calendar apps.
 */
const SharedCalendars = () => {
    const { __, __p } = useI18N();
    const { calendars: api } = useAPI();
    const { workspace } = useWorkspace();
    // A read-only workspace: calendars browsed, not managed or subscribed to.
    const { readOnly } = useWorkspaceState();
    const { enabled, refresh } = useCalendars();
    const [search, setSearch] = useState('');
    const [managing, setManaging] = useState<CalendarTarget | null>(null);
    // Subscribing changes the rows: read them again.
    const [version, setVersion] = useState(0);
    const subscription = useSubscription({
        onChanged: () => setVersion((v) => v + 1),
    });

    const { done, items, loading, sentinelRef } = useAPIQueryPaginated(
        (range) =>
            api.calendarsSharedGet(
                workspace?.id ?? '',
                range,
                search || undefined,
            ),
        PAGE_SIZE,
        [api, workspace, search, version],
        '@busypeople/app/pages/workspace/calendar/shared:calendars',
    );

    useCompactPage({
        breadcrumb: [
            { href: '/', icon: Home, label: __('Home') },
            {
                href: '/calendar/home',
                icon: CalendarRange,
                label: __p('navigation', 'Calendar'),
            },
            { label: __('Shared calendars') },
        ],
        description: __(
            'Subscribe to the shared calendars you want: they show in your list and your calendar apps.',
        ),
        title: __('Shared calendars'),
    });

    if (!enabled) {
        return (
            <Alert>
                <AlertDescription>
                    {__('Calendars are turned off in this workspace.')}
                </AlertDescription>
            </Alert>
        );
    }

    return (
        <div className={cn('flex', 'flex-col', 'gap-4', 'max-w-3xl')}>
            <Input
                clearable
                placeholder={__('Search by name')}
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
            />
            {subscription.error && (
                <Alert variant="destructive">
                    <AlertDescription>{subscription.error}</AlertDescription>
                </Alert>
            )}
            {!loading && done && items.length === 0 && (
                <p className={cn('text-muted-foreground', 'text-sm')}>
                    {search
                        ? __('No shared calendar matches your search.')
                        : __('No shared calendars yet.')}
                </p>
            )}
            <ul
                className={cn('divide-y', 'flex', 'flex-col')}
                data-slot="shared-calendars"
            >
                {items.map((calendar) => {
                    const name = calendar.name || __('Private calendar');
                    return (
                        <li
                            className={cn(
                                'flex',
                                'gap-3',
                                'items-start',
                                'py-3',
                            )}
                            key={calendar.id}
                        >
                            <span
                                aria-hidden
                                className={cn(
                                    'mt-1.5',
                                    'rounded-full',
                                    'shrink-0',
                                    'size-3',
                                )}
                                style={{
                                    backgroundColor:
                                        calendar.pref_color ||
                                        calendar.color ||
                                        'oklch(var(--muted-foreground))',
                                }}
                            />
                            <div
                                className={cn(
                                    'flex',
                                    'flex-1',
                                    'flex-col',
                                    'gap-0.5',
                                    'min-w-0',
                                )}
                            >
                                <div
                                    className={cn(
                                        'flex',
                                        'gap-2',
                                        'items-center',
                                        'min-w-0',
                                    )}
                                >
                                    {/* Opens it, subscribed or not. */}
                                    <Link
                                        className={cn(
                                            'font-medium',
                                            'hover:underline',
                                            'truncate',
                                        )}
                                        to={`/calendar/${calendar.id}`}
                                    >
                                        {name}
                                    </Link>
                                    {calendar.access === 'busy' && (
                                        <Badge variant="secondary">
                                            {__('Busy only')}
                                        </Badge>
                                    )}
                                </div>
                                {calendar.description && (
                                    <p
                                        className={cn(
                                            'line-clamp-2',
                                            'text-muted-foreground',
                                            'text-sm',
                                        )}
                                    >
                                        {calendar.description}
                                    </p>
                                )}
                            </div>
                            {!readOnly && (
                                <div
                                    className={cn('flex', 'gap-2', 'shrink-0')}
                                >
                                    {calendar.can_manage && (
                                        <Button
                                            size="sm"
                                            variant="ghost"
                                            onClick={() =>
                                                setManaging({
                                                    calendar,
                                                    kind: 'edit',
                                                })
                                            }
                                        >
                                            {__('Manage')}
                                        </Button>
                                    )}
                                    {calendar.subscribed ? (
                                        <Button
                                            size="sm"
                                            variant="outline"
                                            onClick={() =>
                                                subscription.unsubscribe({
                                                    id: calendar.id,
                                                    name,
                                                })
                                            }
                                        >
                                            {__('Unsubscribe')}
                                        </Button>
                                    ) : (
                                        <Button
                                            size="sm"
                                            onClick={() =>
                                                void subscription.subscribe(
                                                    calendar.id,
                                                )
                                            }
                                        >
                                            {__('Subscribe')}
                                        </Button>
                                    )}
                                </div>
                            )}
                        </li>
                    );
                })}
            </ul>
            {!done && (
                <div aria-hidden className={cn('h-4')} ref={sentinelRef} />
            )}
            {subscription.dialog}
            <CalendarDialog
                target={managing}
                onOpenChange={(o) => !o && setManaging(null)}
                onSaved={() => {
                    refresh();
                    setVersion((v) => v + 1);
                }}
            />
        </div>
    );
};

export default SharedCalendars;
