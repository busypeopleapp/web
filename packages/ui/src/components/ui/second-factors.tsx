import * as React from 'react';

import { describeError } from '@busypeople/lib/error/describe';
import { browserName } from '@busypeople/lib/strings/user-agent';
import { DateTime } from '@busypeople/lib/time/types';
import type {
    MfaFactorOutput,
    MfaTrustedBrowserOutput,
} from '@busypeople/server/client/api';
import {
    AddFactorDialog,
    type FactorKind,
} from '@busypeople/ui/components/add-factor-dialog';
import { Alert, AlertDescription } from '@busypeople/ui/components/alert';
import { Badge } from '@busypeople/ui/components/badge';
import { Button } from '@busypeople/ui/components/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@busypeople/ui/components/card';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@busypeople/ui/components/dialog';
import { RecoveryCodes } from '@busypeople/ui/components/recovery-codes';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQuery from '@busypeople/ui/hooks/api/use-query';
import useRecentAuth from '@busypeople/ui/hooks/auth/use-recent-auth';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useTransport from '@busypeople/ui/hooks/transport/use';
import useWhenBack from '@busypeople/ui/hooks/transport/use-when-back';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

import { ExternalLink, KeyRound, Monitor, Smartphone } from 'lucide-react';
import { toast } from 'sonner';

interface ISecondFactorsProps {
    /**
     * A session that must add a second factor first: only the choices to
     * add one (the other routes are refused).
     */
    enrollmentOnly?: boolean;
    /** A factor was added and its recovery codes seen. */
    onEnrolled?: () => void;
    /**
     * Opens the workspace's Security page in the system browser, where a
     * security key is added when this page isn't on the workspace's
     * address (`ITransport.authInBrowser`). None there: no way to add one.
     */
    openInBrowser?: () => void;
}

const LOGGER = '@busypeople/ui/components/second-factors';

/**
 * The user's second factors: authenticator apps and security keys (an
 * icon each), to add (the kinds the instance allows) and remove; how many
 * recovery codes are left, to replace; and the browsers trusted to skip
 * the second factor, to forget. Changes need a recent sign-in: the user
 * confirms it is them when asked.
 *
 * Off the workspace's address (`ITransport.authInBrowser`, the desktop
 * app), a security key is added in the system browser, and the list is
 * read again each time the user comes back.
 */
function SecondFactors({
    enrollmentOnly = false,
    onEnrolled,
    openInBrowser,
}: ISecondFactorsProps) {
    const { __, __n, locale } = useI18N();
    const { users } = useAPI();
    const { getLogger } = useLogger();
    const { workspace } = useWorkspace();
    const { dialog: reauth, run } = useRecentAuth();
    const [round, setRound] = React.useState(0);
    const [adding, setAdding] = React.useState<FactorKind | null>(null);
    const [newCodes, setNewCodes] = React.useState<null | string[]>(null);

    const { data, error } = useAPIQuery(
        () => users.usersMeMfaGet(),
        [users, /* effect dep */ round],
        LOGGER,
    );
    const refresh = () => setRound((r) => r + 1);
    const { authInBrowser } = useTransport();
    // Added in the browser meanwhile.
    useWhenBack(!!authInBrowser, refresh);

    const day = (iso: string) =>
        DateTime.fromISO(iso)
            .setLocale(locale?.luxonCode ?? 'en-US')
            .toLocaleString(DateTime.DATE_MED);

    // An action needing a recent sign-in, said when it fails.
    const act = async <T,>(
        action: () => Promise<T>,
        failed: string,
    ): Promise<T | undefined> => {
        try {
            const done = await run(action);
            if (done !== undefined) refresh();
            return done;
        } catch (err) {
            getLogger(LOGGER).debug(
                'second factor change failed',
                describeError(err),
            );
            toast.error(failed);
            return undefined;
        }
    };

    const remove = (factor: MfaFactorOutput) =>
        void act(
            () => users.usersMeMfaFactorIdDelete(factor.id),
            __('The second factor could not be removed.'),
        );

    const replaceCodes = async () => {
        const res = await act(
            () => users.usersMeMfaRecoveryCodesPost(),
            __('New recovery codes could not be made.'),
        );
        if (res) setNewCodes(res.data.recovery_codes);
    };

    const forget = (browser: MfaTrustedBrowserOutput) =>
        void act(
            () => users.usersMeTrustedBrowsersBrowserIdDelete(browser.id),
            __('The browser could not be forgotten.'),
        );

    if (error && !data) {
        return (
            <Alert variant="destructive">
                <AlertDescription>
                    {__('Your second factors could not be loaded.')}
                </AlertDescription>
            </Alert>
        );
    }
    if (!data) return <Skeleton className={cn('h-48', 'rounded-xl')} />;

    const kinds = data.kinds.filter(
        (k): k is FactorKind => k === 'totp' || k === 'webauthn',
    );
    const last = data.factors.length === 1;

    const addButtons = (
        <div className={cn('flex', 'flex-wrap', 'gap-2')}>
            {kinds.includes('totp') && (
                <Button
                    type="button"
                    variant={enrollmentOnly ? 'default' : 'outline'}
                    onClick={() => setAdding('totp')}
                >
                    <Smartphone />
                    {__('Add an authenticator app')}
                </Button>
            )}
            {kinds.includes('webauthn') && !authInBrowser && (
                <Button
                    type="button"
                    variant={enrollmentOnly ? 'default' : 'outline'}
                    onClick={() => setAdding('webauthn')}
                >
                    <KeyRound />
                    {__('Add a security key')}
                </Button>
            )}
            {kinds.includes('webauthn') && authInBrowser && openInBrowser && (
                <span
                    className={cn('flex', 'flex-wrap', 'gap-2', 'items-center')}
                >
                    <Button
                        type="button"
                        variant={enrollmentOnly ? 'default' : 'outline'}
                        onClick={openInBrowser}
                    >
                        <KeyRound />
                        {__('Add a security key')}
                        <ExternalLink />
                    </Button>
                    <span className={cn('text-muted-foreground', 'text-xs')}>
                        {__('Add it in your browser')}
                    </span>
                </span>
            )}
        </div>
    );

    const dialogs = (
        <>
            <AddFactorDialog
                kind={adding}
                onAdded={refresh}
                onDone={onEnrolled}
                onOpenChange={(open) => !open && setAdding(null)}
            />
            <Dialog
                open={newCodes !== null}
                onOpenChange={(open) => !open && setNewCodes(null)}
            >
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>
                            {__('Your new recovery codes')}
                        </DialogTitle>
                        <DialogDescription>
                            {__('Your old recovery codes no longer work.')}
                        </DialogDescription>
                    </DialogHeader>
                    {newCodes && <RecoveryCodes codes={newCodes} />}
                    <DialogFooter>
                        <Button type="button" onClick={() => setNewCodes(null)}>
                            {__('I saved them')}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
            {reauth}
        </>
    );

    if (!data.enabled || !kinds.length) {
        return (
            <Alert>
                <AlertDescription>
                    {__('Second factors are turned off on this instance.')}
                </AlertDescription>
            </Alert>
        );
    }

    if (enrollmentOnly) {
        return (
            <div
                className={cn('flex', 'flex-col', 'gap-4')}
                data-slot="second-factors"
            >
                {addButtons}
                {dialogs}
            </div>
        );
    }

    return (
        <div
            className={cn('flex', 'flex-col', 'gap-6')}
            data-slot="second-factors"
        >
            <Card>
                <CardHeader>
                    <CardTitle>{__('Second factors')}</CardTitle>
                    <CardDescription>
                        {__(
                            'Besides your password, an authenticator app or a security key confirms it is you when you sign in.',
                        )}
                    </CardDescription>
                </CardHeader>
                <CardContent className={cn('flex', 'flex-col', 'gap-4')}>
                    {data.factors.length ? (
                        <ul
                            aria-label={__('Second factors')}
                            className={cn('divide-y', 'flex', 'flex-col')}
                        >
                            {data.factors.map((factor) => {
                                const Icon =
                                    factor.kind === 'webauthn'
                                        ? KeyRound
                                        : Smartphone;
                                return (
                                    <li
                                        className={cn(
                                            'flex',
                                            'flex-wrap',
                                            'gap-3',
                                            'items-center',
                                            'py-3',
                                        )}
                                        key={factor.id}
                                    >
                                        <Icon
                                            aria-label={
                                                factor.kind === 'webauthn'
                                                    ? __('Security key')
                                                    : __('Authenticator app')
                                            }
                                            className={cn(
                                                'shrink-0',
                                                'size-5',
                                                'text-muted-foreground',
                                            )}
                                            role="img"
                                        />
                                        <div
                                            className={cn(
                                                'flex',
                                                'flex-1',
                                                'flex-col',
                                                'min-w-0',
                                            )}
                                        >
                                            <span
                                                className={cn(
                                                    'font-medium',
                                                    'truncate',
                                                )}
                                            >
                                                {factor.name}
                                            </span>
                                            <span
                                                className={cn(
                                                    'text-muted-foreground',
                                                    'text-xs',
                                                )}
                                            >
                                                {__(
                                                    'Added on %s',
                                                    day(factor.created),
                                                )}
                                                {' · '}
                                                {factor.last_used
                                                    ? __(
                                                          'Last used on %s',
                                                          day(factor.last_used),
                                                      )
                                                    : __('Never used')}
                                            </span>
                                        </div>
                                        <Button
                                            confirmOnClick={{
                                                message: last
                                                    ? __(
                                                          'It is your last second factor: your recovery codes are deleted and your trusted browsers forgotten too.',
                                                      )
                                                    : __(
                                                          'It will no longer confirm it is you when you sign in.',
                                                      ),
                                                title: __(
                                                    'Remove "%s"?',
                                                    factor.name,
                                                ),
                                            }}
                                            size="sm"
                                            type="button"
                                            variant="destructive"
                                            onClick={() => remove(factor)}
                                        >
                                            {__('Remove')}
                                        </Button>
                                    </li>
                                );
                            })}
                        </ul>
                    ) : (
                        <p className={cn('text-muted-foreground', 'text-sm')}>
                            {__('You have no second factor yet.')}
                        </p>
                    )}
                    {addButtons}
                </CardContent>
            </Card>

            {data.factors.length > 0 && (
                <Card>
                    <CardHeader>
                        <CardTitle>{__('Recovery codes')}</CardTitle>
                        <CardDescription>
                            {__(
                                'Each one signs you in once when you lose your second factors.',
                            )}
                        </CardDescription>
                    </CardHeader>
                    <CardContent
                        className={cn(
                            'flex',
                            'flex-wrap',
                            'gap-3',
                            'items-center',
                            'justify-between',
                        )}
                    >
                        <span className={cn('text-sm')}>
                            {__n(
                                '%d recovery code left',
                                '%d recovery codes left',
                                data.recovery_codes_left,
                                data.recovery_codes_left,
                            )}
                        </span>
                        <Button
                            confirmOnClick={{
                                message: __(
                                    'Your current recovery codes will stop working.',
                                ),
                                title: __('Get new recovery codes?'),
                            }}
                            size="sm"
                            type="button"
                            variant="outline"
                            onClick={() => void replaceCodes()}
                        >
                            {__('Get new recovery codes')}
                        </Button>
                    </CardContent>
                </Card>
            )}

            {data.trusted_browsers.length > 0 && (
                <Card>
                    <CardHeader>
                        <CardTitle>{__('Trusted browsers')}</CardTitle>
                        <CardDescription>
                            {__(
                                'They skip the second factor when you sign in, until the date shown.',
                            )}
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <ul
                            aria-label={__('Trusted browsers')}
                            className={cn('divide-y', 'flex', 'flex-col')}
                        >
                            {data.trusted_browsers.map((b) => (
                                <li
                                    className={cn(
                                        'flex',
                                        'flex-wrap',
                                        'gap-3',
                                        'items-center',
                                        'py-3',
                                    )}
                                    key={b.id}
                                >
                                    <Monitor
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
                                        <span
                                            className={cn(
                                                'flex',
                                                'flex-wrap',
                                                'gap-2',
                                                'items-center',
                                            )}
                                        >
                                            <span
                                                className={cn(
                                                    'font-medium',
                                                    'truncate',
                                                )}
                                                title={b.user_agent}
                                            >
                                                {browserName(b.user_agent)}
                                            </span>
                                            {b.workspace !== workspace?.id && (
                                                <Badge variant="secondary">
                                                    {__('Another workspace')}
                                                </Badge>
                                            )}
                                        </span>
                                        <span
                                            className={cn(
                                                'text-muted-foreground',
                                                'text-xs',
                                            )}
                                        >
                                            {__(
                                                'Last used on %s',
                                                day(b.last_used),
                                            )}
                                            {' · '}
                                            {__(
                                                'Trusted until %s',
                                                day(b.expires),
                                            )}
                                        </span>
                                    </div>
                                    <Button
                                        size="sm"
                                        type="button"
                                        variant="outline"
                                        onClick={() => forget(b)}
                                    >
                                        {__('Forget')}
                                    </Button>
                                </li>
                            ))}
                        </ul>
                    </CardContent>
                </Card>
            )}
            {dialogs}
        </div>
    );
}

export { SecondFactors, type ISecondFactorsProps };
