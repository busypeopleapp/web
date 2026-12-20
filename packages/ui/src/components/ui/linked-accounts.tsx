import * as React from 'react';

import {
    connectionMethod,
    identityMethod,
    providerName,
} from '@busypeople/lib/auth/sign-in';
import { describeError } from '@busypeople/lib/error/describe';
import {
    isForbiddenError,
    isLastSignInMethodError,
} from '@busypeople/lib/error/service.error';
import { DateTime } from '@busypeople/lib/time/types';
import type { IdentitiesIdentityOutput } from '@busypeople/server/client/api';
import { Alert, AlertDescription } from '@busypeople/ui/components/alert';
import { Button } from '@busypeople/ui/components/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@busypeople/ui/components/card';
import { ProviderLogo } from '@busypeople/ui/components/provider-logo';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQuery from '@busypeople/ui/hooks/api/use-query';
import useProviderStart from '@busypeople/ui/hooks/auth/use-provider-start';
import useRecentAuth from '@busypeople/ui/hooks/auth/use-recent-auth';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useTransport from '@busypeople/ui/hooks/transport/use';
import useWhenBack from '@busypeople/ui/hooks/transport/use-when-back';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

import { ExternalLink } from 'lucide-react';
import { toast } from 'sonner';

interface ILinkedAccountsProps {
    /**
     * Opens the workspace's Security page in the system browser, where an
     * account is linked when this page isn't on the workspace's address
     * (`ITransport.authInBrowser`). None there: no way to link one.
     */
    openInBrowser?: () => void;
    /** The page to come back to after linking a provider. */
    returnTo: string;
}

const LOGGER = '@busypeople/ui/components/linked-accounts';

/**
 * The accounts at social providers and at workspaces' identity providers
 * linked to the user's: each with its email and when it was last used, to
 * unlink (not the last way to sign in of an account without password);
 * then a button for each social provider and identity provider of the
 * workspace not linked yet, which goes there and comes back to `returnTo`.
 * Linking needs a recent sign-in: the user confirms it is them when asked.
 *
 * Off the workspace's address (`ITransport.authInBrowser`, the desktop
 * app), where a provider can't come back, accounts are linked in the
 * system browser, and the list is read again each time the user comes
 * back.
 */
function LinkedAccounts({ openInBrowser, returnTo }: ILinkedAccountsProps) {
    const { __, locale } = useI18N();
    const { users } = useAPI();
    const { getLogger } = useLogger();
    const { signIn } = useWorkspace();
    const { start } = useProviderStart();
    const { dialog: reauth, run } = useRecentAuth();
    const [round, setRound] = React.useState(0);
    const [linking, setLinking] = React.useState<null | string>(null);
    const { authInBrowser } = useTransport();
    // Linked in the browser meanwhile.
    useWhenBack(!!authInBrowser, () => setRound((r) => r + 1));

    const { data, error } = useAPIQuery(
        () => users.usersMeIdentitiesGet(),
        [users, /* effect dep */ round],
        LOGGER,
    );

    const day = (iso: string) =>
        DateTime.fromISO(iso)
            .setLocale(locale?.luxonCode ?? 'en-US')
            .toLocaleString(DateTime.DATE_MED);

    // An identity's name, empty once its identity provider is removed: its
    // provider's then (`OpenID Connect`...).
    const nameOf = (identity: IdentitiesIdentityOutput) =>
        identity.name || providerName(identity.provider);

    const unlink = async (identity: IdentitiesIdentityOutput) => {
        try {
            await users.usersMeIdentitiesIdentityIdDelete(identity.id);
            setRound((r) => r + 1);
        } catch (err) {
            getLogger(LOGGER).debug('unlink failed', describeError(err));
            toast.error(
                isLastSignInMethodError(err)
                    ? __(
                          'This is the last way to sign in to your account: set a password first.',
                      )
                    : __('%s could not be unlinked.', nameOf(identity)),
            );
        }
    };

    const link = async (provider: { id: string; name: string }) => {
        setLinking(provider.id);
        try {
            // Leaves the page when started; undefined when the user did not
            // confirm it was them.
            await run(() => start(provider.id, 'link', returnTo));
        } catch (err) {
            getLogger(LOGGER).debug('link failed', describeError(err));
            toast.error(
                isForbiddenError(err)
                    ? __('This workspace doesn’t offer %s.', provider.name)
                    : __('%s could not be linked.', provider.name),
            );
        } finally {
            setLinking(null);
        }
    };

    if (error && !data) {
        return (
            <Alert variant="destructive">
                <AlertDescription>
                    {__('Your linked accounts could not be loaded.')}
                </AlertDescription>
            </Alert>
        );
    }
    if (!data) return <Skeleton className={cn('h-32', 'rounded-xl')} />;

    const linked = new Set(data.list.map(identityMethod));
    // The workspace's own identity providers that sign in at a start URL
    // (not LDAP), by their method.
    const toLink = [
        ...(signIn?.providers ?? []).map((p) => ({ id: p.id, name: p.name })),
        ...(signIn?.connections ?? [])
            .filter((c) => c.start_url)
            .map((c) => ({
                id: connectionMethod(c.kind, c.id),
                name: c.name,
            })),
    ].filter((p) => !linked.has(p.id));

    return (
        <Card data-slot="linked-accounts">
            <CardHeader>
                <CardTitle>{__('Linked accounts')}</CardTitle>
                <CardDescription>
                    {__(
                        'Sign in with an account you already have at one of these providers.',
                    )}
                </CardDescription>
            </CardHeader>
            <CardContent className={cn('flex', 'flex-col', 'gap-4')}>
                {data.list.length ? (
                    <ul
                        aria-label={__('Linked accounts')}
                        className={cn('divide-y', 'flex', 'flex-col')}
                    >
                        {data.list.map((identity) => (
                            <li
                                className={cn(
                                    'flex',
                                    'flex-wrap',
                                    'gap-3',
                                    'items-center',
                                    'py-3',
                                )}
                                key={identity.id}
                            >
                                <ProviderLogo
                                    className={cn('shrink-0', 'size-5')}
                                    provider={identity.provider}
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
                                        {nameOf(identity)}
                                        {identity.email && (
                                            <span
                                                className={cn(
                                                    'font-normal',
                                                    'text-muted-foreground',
                                                )}
                                            >
                                                {' · '}
                                                {identity.email}
                                            </span>
                                        )}
                                    </span>
                                    <span
                                        className={cn(
                                            'text-muted-foreground',
                                            'text-xs',
                                        )}
                                    >
                                        {__(
                                            'Linked on %s',
                                            day(identity.created),
                                        )}
                                        {' · '}
                                        {identity.last_used
                                            ? __(
                                                  'Last used on %s',
                                                  day(identity.last_used),
                                              )
                                            : __('Never used')}
                                    </span>
                                </div>
                                <Button
                                    confirmOnClick={{
                                        message: __(
                                            'You will no longer sign in with this %s account.',
                                            nameOf(identity),
                                        ),
                                        title: __(
                                            'Unlink %s?',
                                            nameOf(identity),
                                        ),
                                    }}
                                    disabled={!identity.removable}
                                    size="sm"
                                    title={
                                        identity.removable
                                            ? undefined
                                            : __(
                                                  'This is the last way to sign in to your account: set a password first.',
                                              )
                                    }
                                    type="button"
                                    variant="outline"
                                    onClick={() => void unlink(identity)}
                                >
                                    {__('Unlink')}
                                </Button>
                            </li>
                        ))}
                    </ul>
                ) : (
                    <p className={cn('text-muted-foreground', 'text-sm')}>
                        {__('No account is linked yet.')}
                    </p>
                )}
                {data.list.some((i) => !i.removable) && (
                    <p className={cn('text-muted-foreground', 'text-xs')}>
                        {__(
                            'This is the last way to sign in to your account: set a password first.',
                        )}
                    </p>
                )}
                {toLink.length > 0 && !authInBrowser && (
                    <div className={cn('flex', 'flex-wrap', 'gap-2')}>
                        {toLink.map((p) => (
                            <Button
                                disabled={linking !== null}
                                key={p.id}
                                type="button"
                                variant="outline"
                                onClick={() => void link(p)}
                            >
                                <ProviderLogo provider={p.id} />
                                {__('Link %s', p.name)}
                            </Button>
                        ))}
                    </div>
                )}
                {toLink.length > 0 && authInBrowser && openInBrowser && (
                    <div
                        className={cn(
                            'flex',
                            'flex-wrap',
                            'gap-2',
                            'items-center',
                        )}
                    >
                        {toLink.map((p) => (
                            <Button
                                key={p.id}
                                type="button"
                                variant="outline"
                                onClick={openInBrowser}
                            >
                                <ProviderLogo provider={p.id} />
                                {__('Link %s', p.name)}
                                <ExternalLink />
                            </Button>
                        ))}
                        <span
                            className={cn('text-muted-foreground', 'text-xs')}
                        >
                            {__('Link it in your browser')}
                        </span>
                    </div>
                )}
                {reauth}
            </CardContent>
        </Card>
    );
}

export { LinkedAccounts, type ILinkedAccountsProps };
