import * as React from 'react';

import {
    formatDay,
    webcalURL,
} from '@busypeople/app/pages/workspace/calendar/feed';
import { SyncOffNote } from '@busypeople/app/pages/workspace/calendar/sync-off';
import { useCalendarSync } from '@busypeople/app/pages/workspace/calendar/use-calendar-sync';
import { describeError } from '@busypeople/lib/error/describe';
import { getServiceError } from '@busypeople/lib/error/service.error';
import type { CalendarsFeedOutput as Feed } from '@busypeople/server/client/api';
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
import { Badge } from '@busypeople/ui/components/badge';
import { Button } from '@busypeople/ui/components/button';
import { CopyField } from '@busypeople/ui/components/copy-field';
import { ReadOnlyNote } from '@busypeople/ui/components/read-only-note';
import { RelativeTime } from '@busypeople/ui/components/relative-time';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import useAPI from '@busypeople/ui/hooks/api/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import useWorkspaceState from '@busypeople/ui/hooks/workspace/use-state';
import { cn } from '@busypeople/ui/lib/utils';

import { ExternalLink, TriangleAlert } from 'lucide-react';

/** What a feed is for: a calendar, or a project's calendar. */
export interface IFeedTarget {
    /** The calendar's id, or the project's. */
    id: string;
    kind: 'calendar' | 'project';
    /** Its name, under the dialog's title. */
    name: string;
}

/**
 * The user's feed of a calendar:
 * - `none`: no feed (or no longer allowed one);
 * - `created`: just made, its URL known this once;
 * - `existing`: made earlier, its URL no longer known.
 */
type FeedState =
    | { feed: Feed; kind: 'created'; url: string }
    | { feed: Feed; kind: 'existing' }
    | { kind: 'loading' }
    | { kind: 'none' };

/**
 * The secret, read-only `.ics` link of one calendar, for apps that add a
 * calendar by link (Google Calendar, Outlook…): make it, copy it, replace
 * or revoke it.
 */
export function IcsFeedPanel({ target }: { target: IFeedTarget }) {
    const { __, __p, locale } = useI18N();
    const { calendars: api } = useAPI();
    const { workspace } = useWorkspace();
    // A read-only workspace: a link already made keeps working, none is
    // created or revoked.
    const { readOnly } = useWorkspaceState();
    // External sync off (the plan, or the admins): no link made, the one
    // made before paused, still revocable.
    const sync = useCalendarSync();
    const { getLogger } = useLogger();
    const logger = React.useMemo(
        () => getLogger('@busypeople/app/pages/workspace/calendar:feed'),
        [getLogger],
    );
    const [state, setState] = React.useState<FeedState>({ kind: 'loading' });
    const [busy, setBusy] = React.useState(false);
    const [error, setError] = React.useState<null | string>(null);
    const [confirming, setConfirming] = React.useState<
        'replace' | 'revoke' | null
    >(null);
    const workspaceId = workspace?.id ?? '';
    // Sync went off: its note replaces the refusal.
    React.useEffect(() => {
        if (sync.off) setError(null);
    }, [sync.off]);

    const request = React.useMemo(
        () =>
            target.kind === 'calendar'
                ? {
                      create: () =>
                          api.calendarsIdFeedPost(workspaceId, target.id),
                      read: () =>
                          api.calendarsIdFeedGet(workspaceId, target.id),
                      revoke: () =>
                          api.calendarsIdFeedDelete(workspaceId, target.id),
                  }
                : {
                      create: () =>
                          api.calendarsProjectsProjectFeedPost(
                              workspaceId,
                              target.id,
                          ),
                      read: () =>
                          api.calendarsProjectsProjectFeedGet(
                              workspaceId,
                              target.id,
                          ),
                      revoke: () =>
                          api.calendarsProjectsProjectFeedDelete(
                              workspaceId,
                              target.id,
                          ),
                  },
        [api, target.id, target.kind, workspaceId],
    );

    const status = (err: unknown) =>
        (err as { response?: { status?: number } } | null)?.response?.status;

    // Opened: the feed made earlier, if any (403: no longer allowed).
    React.useEffect(() => {
        let cancelled = false;
        request
            .read()
            .then((res) => {
                if (!cancelled) setState({ feed: res.data, kind: 'existing' });
            })
            .catch((err: unknown) => {
                if (cancelled) return;
                const code = status(err);
                if (code !== 404 && code !== 403) {
                    logger.debug('could not read a feed', describeError(err));
                    setError(__('The link could not be read.'));
                }
                setState({ kind: 'none' });
            });
        return () => {
            cancelled = true;
        };
    }, [__, logger, request]);

    const create = () => {
        setBusy(true);
        setError(null);
        request
            .create()
            .then((res) =>
                setState({
                    feed: res.data,
                    kind: 'created',
                    url: res.data.url ?? '',
                }),
            )
            .catch((err: unknown) => {
                logger.debug('could not make a feed', describeError(err));
                sync.refused(err);
                setError(
                    getServiceError(err)?.message ??
                        __('The link could not be created.'),
                );
            })
            .finally(() => setBusy(false));
    };

    const revoke = () => {
        setBusy(true);
        setError(null);
        request
            .revoke()
            .then(() => setState({ kind: 'none' }))
            .catch((err: unknown) => {
                // Gone already: the same.
                if (status(err) === 404) {
                    setState({ kind: 'none' });
                    return;
                }
                logger.debug('could not revoke a feed', describeError(err));
                setError(
                    getServiceError(err)?.message ??
                        __('The link could not be revoked.'),
                );
            })
            .finally(() => setBusy(false));
    };

    const date = (iso: string) => formatDay(iso, locale.luxonCode);

    const muted = cn('text-muted-foreground', 'text-sm');

    return (
        <div className={cn('flex', 'flex-col', 'gap-4')}>
            {error && (
                <Alert variant="destructive">
                    <AlertDescription>{error}</AlertDescription>
                </Alert>
            )}
            {(state.kind === 'loading' || !sync.ready) && (
                <Skeleton className={cn('h-20', 'w-full')} />
            )}
            {sync.ready && sync.off && state.kind !== 'loading' && (
                <SyncOffNote existing={state.kind !== 'none'} off={sync.off} />
            )}
            {sync.ready && !sync.off && state.kind === 'none' && (
                <>
                    <p className={muted}>
                        {__(
                            'Get a private link to see this calendar in Google Calendar, Apple Calendar or Outlook.',
                        )}
                    </p>
                    {readOnly ? (
                        <ReadOnlyNote className={cn('justify-start', 'px-0')} />
                    ) : (
                        <Button
                            className={cn('self-start')}
                            disabled={busy}
                            type="button"
                            onClick={create}
                        >
                            {__('Create link')}
                        </Button>
                    )}
                </>
            )}
            {sync.ready && state.kind === 'created' && (
                <>
                    <CopyField
                        label={__('Calendar link')}
                        slot="calendar-feed-url"
                        value={state.url}
                    />
                    <Button
                        asChild
                        className={cn('self-start')}
                        variant="secondary"
                    >
                        <a href={webcalURL(state.url)}>
                            <ExternalLink />
                            {__('Open in my calendar app')}
                        </a>
                    </Button>
                    <p className={muted}>
                        {__(
                            'Google Calendar: Other calendars → + → From URL → paste the link.',
                        )}
                    </p>
                    <Alert variant="warning">
                        <TriangleAlert />
                        <AlertTitle>{__('Keep this link private')}</AlertTitle>
                        <AlertDescription>
                            {__(
                                'Anyone with this link can see this calendar. You won’t be able to see the link again: copy it now.',
                            )}
                        </AlertDescription>
                    </Alert>
                </>
            )}
            {sync.ready && state.kind === 'existing' && (
                <>
                    {sync.off && (
                        <Badge className={cn('self-start')} variant="secondary">
                            {__p('calendar-sync', 'Paused')}
                        </Badge>
                    )}
                    <p className={muted} data-slot="calendar-feed-status">
                        {state.feed.last_used_at ? (
                            <RelativeTime
                                at={state.feed.last_used_at}
                                sentence={(ago) =>
                                    __(
                                        'Link created on %s, last used %s.',
                                        date(state.feed.created_at),
                                        ago,
                                    )
                                }
                            />
                        ) : (
                            __(
                                'Link created on %s, never used yet.',
                                date(state.feed.created_at),
                            )
                        )}
                    </p>
                    {!sync.off && (
                        <p className={muted}>
                            {__(
                                'For security, the link can’t be shown again. Create a new one to add this calendar to another app.',
                            )}
                        </p>
                    )}
                    {readOnly ? (
                        <ReadOnlyNote className={cn('justify-start', 'px-0')} />
                    ) : (
                        <div className={cn('flex', 'flex-wrap', 'gap-2')}>
                            {!sync.off && (
                                <Button
                                    disabled={busy}
                                    type="button"
                                    onClick={() => setConfirming('replace')}
                                >
                                    {__('Create a new link')}
                                </Button>
                            )}
                            <Button
                                disabled={busy}
                                type="button"
                                variant="outline"
                                onClick={() => setConfirming('revoke')}
                            >
                                {__('Revoke link')}
                            </Button>
                        </div>
                    )}
                </>
            )}
            {state.kind !== 'loading' && sync.ready && (
                <details className={cn('text-sm')}>
                    <summary className={cn('cursor-pointer', 'font-medium')}>
                        {__('What your calendar app shows')}
                    </summary>
                    <ul
                        className={cn(
                            'flex',
                            'flex-col',
                            'gap-1',
                            'list-disc',
                            'mt-2',
                            'pl-5',
                            'text-muted-foreground',
                        )}
                    >
                        {target.kind === 'project' ? (
                            <>
                                <li>
                                    {__(
                                        'Its tasks on their due date, its sprints and milestones, from one year ago to five years ahead.',
                                    )}
                                </li>
                                <li>{__('Done ones are marked with a ✓.')}</li>
                                <li>
                                    {__(
                                        'They show as free time: they don’t make you busy.',
                                    )}
                                </li>
                            </>
                        ) : (
                            <>
                                <li>
                                    {__(
                                        'Events from one year ago to five years ahead, repeating ones included.',
                                    )}
                                </li>
                                <li>
                                    {__(
                                        'Others’ private events appear as “Busy”, without details.',
                                    )}
                                </li>
                                <li>
                                    {__(
                                        'Members invited, by name with their answers, never their email addresses. External people are left out. Answer invitations in BusyPeople.',
                                    )}
                                </li>
                            </>
                        )}
                        <li>
                            {__(
                                'Calendar apps refresh it on their own schedule, about every hour: changes can take a while to appear.',
                            )}
                        </li>
                    </ul>
                </details>
            )}
            <AlertDialog
                open={confirming !== null}
                onOpenChange={(o) => !o && setConfirming(null)}
            >
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>
                            {confirming === 'revoke'
                                ? __('Revoke the link?')
                                : __('Create a new link?')}
                        </AlertDialogTitle>
                        <AlertDialogDescription>
                            {__(
                                'The current link will stop working in every app that uses it.',
                            )}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>{__('Cancel')}</AlertDialogCancel>
                        <AlertDialogAction
                            className={cn(
                                confirming === 'revoke' && 'bg-destructive',
                                confirming === 'revoke' && 'text-white',
                            )}
                            onClick={() =>
                                confirming === 'revoke' ? revoke() : create()
                            }
                        >
                            {confirming === 'revoke'
                                ? __('Revoke link')
                                : __('Create a new link')}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
}
