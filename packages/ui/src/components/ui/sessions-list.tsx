import * as React from 'react';

import { describeError } from '@busypeople/lib/error/describe';
import {
    isNotFoundError,
    isRangeNotSatisfiableError,
} from '@busypeople/lib/error/service.error';
import { DateTime } from '@busypeople/lib/time/types';
import {
    type UsersUserSessionOutput as Session,
    type UsersUserSessionOutputLocation as Location,
    UsersUserSessionOutputClientKindEnum as Kind,
} from '@busypeople/server/client/api';
import { Alert, AlertDescription } from '@busypeople/ui/components/alert';
import { Badge } from '@busypeople/ui/components/badge';
import { Button } from '@busypeople/ui/components/button';
import { Card, CardContent } from '@busypeople/ui/components/card';
import { RelativeTime } from '@busypeople/ui/components/relative-time';
import { SessionNameForm } from '@busypeople/ui/components/session-name-form';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQueryPaginated from '@busypeople/ui/hooks/api/use-query-paginated';
import useRecentAuth from '@busypeople/ui/hooks/auth/use-recent-auth';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useRealtime from '@busypeople/ui/hooks/realtime/use';
import useMissedChanges from '@busypeople/ui/hooks/realtime/use-missed-changes';
import { cn } from '@busypeople/ui/lib/utils';

import {
    CircleHelp,
    Globe,
    Laptop,
    type LucideIcon,
    Smartphone,
    Tablet,
} from 'lucide-react';
import { toast } from 'sonner';

const LOGGER = '@busypeople/ui/components/sessions-list';

/** Sessions asked for at a time. */
const PAGE_SIZE = 20;

/** The icon of a kind of client; a kind added later is unknown. */
const ICONS: Partial<Record<string, LucideIcon>> = {
    [Kind.Android]: Smartphone,
    [Kind.Desktop]: Laptop,
    [Kind.Ipad]: Tablet,
    [Kind.Iphone]: Smartphone,
    [Kind.Web]: Globe,
};

/** A country's name in `locale`, or its code when unknown. */
function countryName(code: string, locale: string): string {
    try {
        return (
            new Intl.DisplayNames([locale], { type: 'region' }).of(code) ?? code
        );
    } catch {
        return code;
    }
}

/** Where a session signed in from: city, region, country. */
function place(location: Location, locale: string): string {
    return [
        location.city,
        location.region,
        countryName(location.country, locale),
    ]
        .filter(Boolean)
        .join(', ');
}

/**
 * The user's active sessions, in every workspace and outside any: the
 * device and app of each one, where and how it signed in, and when it was
 * last used; the current one first and marked (the server's order), the
 * next ones loaded by page as the list is scrolled. Any other can be
 * signed out, or all of them at once (after confirming it is the user).
 * A session's name, when given, is its title, else its device's name;
 * the current one can be renamed. Follows the sessions starting and ending elsewhere (`sessions.changed`).
 * Every change reads the list again from its first page.
 */
function SessionsList() {
    const { __, __n, __p, locale } = useI18N();
    const { users } = useAPI();
    const { getLogger } = useLogger();
    const { subscribe } = useRealtime();
    const { dialog: reauth, run } = useRecentAuth();
    const [round, setRound] = React.useState(0);
    const [renaming, setRenaming] = React.useState(false);
    const refresh = React.useCallback(() => setRound((r) => r + 1), []);
    const luxon = locale?.luxonCode ?? 'en-US';

    const {
        done,
        error,
        items: sessions,
        loading,
        sentinelRef,
        total,
    } = useAPIQueryPaginated(
        (range) => users.usersMeSessionsGet(range),
        PAGE_SIZE,
        [users, /* effect dep */ round],
        LOGGER,
    );

    // A page past the end (sessions ended while paging): from the first
    // page again. Never for the first page itself, which can't be past it.
    const pastTheEnd = isRangeNotSatisfiableError(error) && sessions.length > 0;
    React.useEffect(() => {
        if (pastTheEnd) refresh();
    }, [pastTheEnd, refresh]);

    // Started or ended elsewhere: read again.
    React.useEffect(
        () =>
            subscribe((frame) => {
                if (frame.type === 'sessions.changed') refresh();
            }),
        [refresh, subscribe],
    );
    useMissedChanges(refresh);

    const when = (iso: string) =>
        DateTime.fromISO(iso)
            .setLocale(luxon)
            .toLocaleString(DateTime.DATETIME_MED);
    const signedIn = (session: Session) =>
        __(
            'Signed in on %s, expires on %s',
            when(session.created),
            when(session.expires_at),
        );

    const end = async (session: Session) => {
        try {
            await users.usersMeSessionsSessionIdDelete(session.id);
        } catch (err) {
            // Already gone: the list says so once read again.
            if (!isNotFoundError(err)) {
                getLogger(LOGGER).debug(
                    'ending a session failed',
                    describeError(err),
                );
                toast.error(__('The session could not be signed out.'));
            }
        }
        refresh();
    };

    const endOthers = async () => {
        try {
            const res = await run(() => users.usersMeSessionsDelete());
            if (!res) return;
            toast.success(
                __n(
                    '%d session signed out.',
                    '%d sessions signed out.',
                    res.data.ended,
                    res.data.ended,
                ),
            );
        } catch (err) {
            getLogger(LOGGER).debug(
                'ending the other sessions failed',
                describeError(err),
            );
            toast.error(__('Your other sessions could not be signed out.'));
        }
        refresh();
    };

    if (error && !sessions.length) {
        return (
            <Alert variant="destructive">
                <AlertDescription>
                    {__('Your sessions could not be loaded.')}
                </AlertDescription>
            </Alert>
        );
    }
    if (!sessions.length) {
        return <Skeleton className={cn('h-48', 'rounded-xl')} />;
    }

    // All but this one, on every page: the total once known.
    const others = (total ?? sessions.length) - 1;

    // What signed in: the browser and system for the web, else the app.
    // An unknown kind (or one added later) names no app.
    const device = (session: Session) => {
        const { kind, name, version } = session.client;
        const app =
            kind === Kind.Web
                ? session.browser
                : kind in ICONS
                  ? [name, version].filter(Boolean).join(' ')
                  : null;
        if (app && session.os) {
            return __p('session-device', '%s on %s', app, session.os);
        }
        return app || session.os || __('Unknown device');
    };

    // Its name when given, else its device's name (set in its system, sent
    // by the apps only), else what signed in. Older servers send no
    // device's name: like none.
    const title = (session: Session) =>
        session.name || session.device_name || device(session);

    // Under the title, what signed in when the title isn't it, and the
    // device's name when the title is the session's own name.
    const subtitle = (session: Session) => {
        if (session.name) {
            return [device(session), session.device_name]
                .filter(Boolean)
                .join(' · ');
        }
        return session.device_name ? device(session) : null;
    };

    const method = (session: Session) =>
        session.method_name ??
        (session.method === 'password' ? __('Password') : session.method);

    return (
        <Card data-slot="sessions-list">
            <CardContent className={cn('flex', 'flex-col', 'gap-4')}>
                <ul
                    aria-label={__('Sessions')}
                    className={cn('divide-y', 'flex', 'flex-col')}
                >
                    {sessions.map((session) => {
                        const Icon = ICONS[session.client.kind] ?? CircleHelp;
                        const details = [
                            session.workspace?.name ??
                                __('Outside any workspace'),
                            session.location
                                ? place(session.location, luxon)
                                : __('Unknown location'),
                            session.ip,
                            method(session),
                        ].filter(Boolean);
                        return (
                            <li
                                className={cn(
                                    'flex',
                                    'flex-wrap',
                                    'gap-3',
                                    'items-center',
                                    'py-3',
                                )}
                                key={session.id}
                            >
                                <Icon
                                    aria-hidden
                                    className={cn(
                                        'shrink-0',
                                        'size-5',
                                        'text-muted-foreground',
                                    )}
                                />
                                <div
                                    className={cn(
                                        'flex',
                                        'flex-1',
                                        'flex-col',
                                        'min-w-0',
                                    )}
                                >
                                    {session.current && renaming ? (
                                        <SessionNameForm
                                            name={session.name}
                                            onDone={(saved) => {
                                                setRenaming(false);
                                                if (saved) refresh();
                                            }}
                                        />
                                    ) : (
                                        <span
                                            className={cn(
                                                'flex',
                                                'gap-2',
                                                'items-center',
                                            )}
                                        >
                                            <span
                                                className={cn(
                                                    'font-medium',
                                                    'truncate',
                                                )}
                                                data-slot="session-title"
                                            >
                                                {title(session)}
                                            </span>
                                            {session.current && (
                                                <Badge variant="secondary">
                                                    {__('This session')}
                                                </Badge>
                                            )}
                                        </span>
                                    )}
                                    {subtitle(session) && (
                                        <span
                                            className={cn(
                                                'text-muted-foreground',
                                                'text-xs',
                                                'truncate',
                                            )}
                                            data-slot="session-device"
                                        >
                                            {subtitle(session)}
                                        </span>
                                    )}
                                    <span
                                        className={cn(
                                            'text-muted-foreground',
                                            'text-xs',
                                        )}
                                    >
                                        {details.join(' · ')}
                                    </span>
                                    <span
                                        className={cn(
                                            'text-muted-foreground',
                                            'text-xs',
                                        )}
                                        title={
                                            session.current
                                                ? signedIn(session)
                                                : undefined
                                        }
                                    >
                                        {session.current ? (
                                            __('Active now')
                                        ) : (
                                            <RelativeTime
                                                at={session.last_used_at}
                                                sentence={(ago) =>
                                                    __('Last active %s', ago)
                                                }
                                                tooltip={(exact) => (
                                                    <>
                                                        {exact}
                                                        <br />
                                                        {signedIn(session)}
                                                    </>
                                                )}
                                            />
                                        )}
                                    </span>
                                </div>
                                {session.current && !renaming && (
                                    <Button
                                        size="sm"
                                        type="button"
                                        variant="outline"
                                        onClick={() => setRenaming(true)}
                                    >
                                        {__p('session-action', 'Rename')}
                                    </Button>
                                )}
                                {!session.current && (
                                    <Button
                                        confirmOnClick={{
                                            message: __(
                                                'This device will have to sign in again.',
                                            ),
                                            title: __(
                                                'Sign out "%s"?',
                                                title(session),
                                            ),
                                        }}
                                        size="sm"
                                        type="button"
                                        variant="outline"
                                        onClick={() => void end(session)}
                                    >
                                        {__p('session-action', 'Sign out')}
                                    </Button>
                                )}
                            </li>
                        );
                    })}
                </ul>
                {/* The next page, once scrolled to the end. */}
                {loading && <Skeleton className={cn('h-14', 'w-full')} />}
                {!done && <div className={cn('h-1')} ref={sentinelRef} />}
                {error && !pastTheEnd && (
                    <Alert variant="destructive">
                        <AlertDescription>
                            {__('More sessions could not be loaded.')}
                        </AlertDescription>
                    </Alert>
                )}
                {others > 0 && (
                    <div className={cn('flex', 'justify-end')}>
                        <Button
                            confirmOnClick={{
                                message: __n(
                                    'The %d other device will have to sign in again. This one stays signed in.',
                                    'The %d other devices will have to sign in again. This one stays signed in.',
                                    others,
                                    others,
                                ),
                                title: __('Sign out all other sessions?'),
                            }}
                            type="button"
                            variant="destructive"
                            onClick={() => void endOthers()}
                        >
                            {__('Sign out all other sessions')}
                        </Button>
                    </div>
                )}
                {reauth}
            </CardContent>
        </Card>
    );
}

export { SessionsList };
