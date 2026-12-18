import { type ReactNode, useRef, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';

import { describeError } from '@busypeople/lib/error/describe';
import { getServiceErrorCode } from '@busypeople/lib/error/service.error';
import { setServiceErrors } from '@busypeople/lib/form/set-service-errors';
import { clientLogoURL } from '@busypeople/lib/oauth/logo';
import {
    approvedScopes,
    baseScope,
    grantsWrite,
    isScopeBlocked,
} from '@busypeople/lib/oauth/scopes';
import type { OauthRequestOutput } from '@busypeople/server/client/api';
import {
    Alert,
    AlertDescription,
    AlertTitle,
} from '@busypeople/ui/components/alert';
import { Avatar } from '@busypeople/ui/components/avatar';
import BPLogo from '@busypeople/ui/components/bp-logo';
import { Button } from '@busypeople/ui/components/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardFooter,
    CardHeader,
    CardTitle,
} from '@busypeople/ui/components/card';
import { Checkbox } from '@busypeople/ui/components/checkbox';
import { Form, FormField, FormRootError } from '@busypeople/ui/components/form';
import { Label } from '@busypeople/ui/components/label';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQuery from '@busypeople/ui/hooks/api/use-query';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useOAuthResourceName from '@busypeople/ui/hooks/oauth/use-resource-name';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

import { zodResolver } from '@hookform/resolvers/zod';
import {
    Eye,
    KeyRound,
    Lock,
    MailPlus,
    PenLine,
    ShieldCheck,
    TriangleAlert,
} from 'lucide-react';
import * as z from 'zod';

// The scopes left unchecked: every one asked for is approved by default.
const schema = z.object({ declined: z.array(z.string()) });
type Values = z.infer<typeof schema>;

interface IOAuthConsentProps {
    /** Whether the user administers the workspace (who to ask, else). */
    admin: boolean;
    /** Leaves the app for the client (a full navigation by default). */
    navigate?: (url: string) => void;
    /** The authorization request's id (`?request=`); none: expired. */
    requestId: null | string;
    /** For admins, when MCP is off: a link to the setting. */
    settingsLink?: ReactNode;
}

/** Leaves the app: the client takes over. */
const leave = (url: string) => window.location.assign(url);

/** A card with a title and a message, and nothing to do but go back. */
function Notice({ children, title }: { children: ReactNode; title: string }) {
    return (
        <Card className={cn('max-w-xl', 'w-full')} data-slot="oauth-consent">
            <CardHeader>
                <CardTitle>{title}</CardTitle>
                <CardDescription>{children}</CardDescription>
            </CardHeader>
        </Card>
    );
}

/**
 * The page an app (an OAuth client, such as an MCP client) sends the user
 * to: what it asks to reach and do in this workspace, as them, and the
 * choice to approve (every scope asked for, or fewer: never without the
 * base one) or deny. Either way, the browser goes back to
 * the app. When MCP can't be used here (the plan, or admins didn't turn it
 * on), it says why and only offers to cancel.
 */
function OAuthConsent({
    admin,
    navigate = leave,
    requestId,
    settingsLink,
}: IOAuthConsentProps) {
    const { __ } = useI18N();
    const { oauth: api, serverURL } = useAPI();
    const { workspace } = useWorkspace();
    const { getLogger } = useLogger();
    const workspaceId = workspace?.id ?? '';

    const { data: request, error } = useAPIQuery(
        () =>
            requestId
                ? api.oauthRequestsIdGet(workspaceId, requestId)
                : Promise.reject(new Error('no request id')),
        [api, requestId, workspaceId],
        '@busypeople/ui/components/oauth-consent:request',
    );

    const form = useForm<Values>({
        defaultValues: { declined: [] },
        resolver: zodResolver(schema),
    });
    const base = request
        ? baseScope(request.resource, request.scopes)
        : undefined;
    const declined = useWatch({ control: form.control, name: 'declined' });
    // What approving gives, with these scopes left unchecked.
    const approved = (unchecked: string[]) =>
        request
            ? approvedScopes(
                  request.scopes,
                  request.scopes.filter((s) => !unchecked.includes(s)),
                  base,
              )
            : [];

    // Once sent, never twice: the page stays put until the browser leaves.
    const sent = useRef(false);
    const [leaving, setLeaving] = useState<'approve' | 'deny' | null>(null);
    // Answered elsewhere, or expired since it was shown.
    const [gone, setGone] = useState<'answered' | 'expired' | null>(null);

    const decide = async (approve: boolean, values?: Values) => {
        if (!request || sent.current) return;
        sent.current = true;
        setLeaving(approve ? 'approve' : 'deny');
        try {
            const res = await api.oauthRequestsIdPost(workspaceId, request.id, {
                approve,
                ...(approve && values
                    ? { scopes: approved(values.declined) }
                    : {}),
            });
            navigate(res.data.redirect_url);
        } catch (err) {
            getLogger('@busypeople/ui/components/oauth-consent:decide').debug(
                'failed to answer the authorization request',
                { approve, ...describeError(err) },
            );
            const code = getServiceErrorCode(err);
            if (code === 'Conflict') {
                setGone('answered');
                return;
            }
            if (code === 'NotFound') {
                setGone('expired');
                return;
            }
            sent.current = false;
            setLeaving(null);
            // The scopes refused (400): the server's words, on them.
            // Anything else: try again.
            if (code === 'InvalidRequest' || code === 'BadRequest') {
                setServiceErrors(form, err, { fields: { scopes: 'declined' } });
                return;
            }
            form.setError('root', {
                message: __('An error occurred, please try again.'),
            });
        }
    };

    if (!requestId || gone === 'expired') {
        return (
            <Notice title={__('This link has expired')}>
                {__(
                    'Authorization requests last 10 minutes. Start again from your AI app.',
                )}
            </Notice>
        );
    }
    if (gone === 'answered') {
        return (
            <Notice title={__('Already answered')}>
                {__(
                    'This request was already approved or denied. Start again from your AI app if needed.',
                )}
            </Notice>
        );
    }
    if (error) {
        const code = getServiceErrorCode(error);
        if (code === 'NotFound') {
            return (
                <Notice title={__('This link has expired')}>
                    {__(
                        'Authorization requests last 10 minutes. Start again from your AI app.',
                    )}
                </Notice>
            );
        }
        if (code === 'Forbidden') {
            return (
                <Notice title={__('Wrong workspace')}>
                    {__(
                        'This request is for another workspace. Open it from the workspace you want to connect.',
                    )}
                </Notice>
            );
        }
        return (
            <Notice title={__('Something went wrong')}>
                {__(
                    'The request couldn’t be loaded. Reload the page to try again.',
                )}
            </Notice>
        );
    }
    if (!request) {
        return (
            <Card
                aria-busy
                className={cn('max-w-xl', 'w-full')}
                data-slot="oauth-consent"
            >
                <CardHeader>
                    <Skeleton className={cn('h-6', 'w-3/4')} />
                    <Skeleton className={cn('h-4', 'w-1/2')} />
                </CardHeader>
                <CardContent className={cn('flex', 'flex-col', 'gap-2')}>
                    <Skeleton className={cn('h-4', 'w-full')} />
                    <Skeleton className={cn('h-4', 'w-full')} />
                </CardContent>
            </Card>
        );
    }

    return (
        <Form
            className={cn('max-w-xl', 'w-full')}
            form={form}
            onSubmit={(values) => decide(true, values)}
        >
            <Card data-slot="oauth-consent">
                <CardHeader className={cn('text-center')}>
                    <Connection
                        logo={clientLogoURL(
                            request.client.logo_uri,
                            serverURL,
                            128,
                        )}
                        name={request.client.name}
                        write={grantsWrite(approved(declined), base)}
                    />
                    <CardTitle>
                        {__(
                            '%s wants to access %s as you',
                            request.client.name,
                            request.workspace.name,
                        )}
                    </CardTitle>
                    <CardDescription>
                        <ClientOrigin request={request} />
                    </CardDescription>
                </CardHeader>
                <CardContent className={cn('flex', 'flex-col', 'gap-5')}>
                    {request.available ? (
                        <>
                            <FormField
                                control={form.control}
                                label={__('Access to give')}
                                name="declined"
                            >
                                {({ field, id }) => (
                                    <Scopes
                                        approved={approved(field.value)}
                                        base={base}
                                        declined={field.value}
                                        disabled={leaving !== null}
                                        id={id}
                                        resource={request.resource}
                                        scopes={request.scopes}
                                        onChange={field.onChange}
                                    />
                                )}
                            </FormField>
                            <Alert>
                                <ShieldCheck />
                                <AlertDescription>
                                    {__(
                                        'The app sees only what you can see, never your private conversations (they’re end-to-end encrypted). You can disconnect it at any time in Preferences > Connected apps.',
                                    )}
                                </AlertDescription>
                            </Alert>
                        </>
                    ) : (
                        <Alert variant="warning">
                            <Lock />
                            <AlertTitle>
                                {__('AI assistants aren’t available here')}
                            </AlertTitle>
                            <AlertDescription>
                                <p>
                                    {request.unavailable_reason === 'plan'
                                        ? __(
                                              'This workspace’s plan doesn’t include AI assistants (MCP).',
                                          )
                                        : admin
                                          ? __(
                                                'AI assistants (MCP) are turned off in this workspace. Turn them on in the workspace settings, then start again from your app.',
                                            )
                                          : __(
                                                'AI assistants (MCP) are turned off in this workspace. Ask a workspace admin to enable them.',
                                            )}
                                </p>
                                {admin &&
                                    request.unavailable_reason === 'disabled' &&
                                    settingsLink}
                            </AlertDescription>
                        </Alert>
                    )}
                    <FormRootError />
                </CardContent>
                <CardFooter
                    className={cn('flex', 'flex-wrap', 'gap-2', 'justify-end')}
                >
                    <Button
                        disabled={leaving !== null}
                        size="lg"
                        type="button"
                        variant="outline"
                        onClick={() => void decide(false)}
                    >
                        {request.available ? __('Deny') : __('Cancel')}
                    </Button>
                    {request.available && (
                        <Button
                            disabled={leaving !== null}
                            size="lg"
                            type="submit"
                        >
                            {__('Approve')}
                        </Button>
                    )}
                </CardFooter>
            </Card>
        </Form>
    );
}

/**
 * The app and BusyPeople, side by side, joined by what flows between them:
 * reading only (BusyPeople to the app), or reading and acting (both ways).
 */
function Connection({
    logo,
    name,
    write,
}: {
    logo: string | undefined;
    name: string;
    write: boolean;
}) {
    const { __ } = useI18N();
    return (
        <div
            aria-label={
                write
                    ? __('%s reads from and acts in BusyPeople', name)
                    : __('%s reads from BusyPeople', name)
            }
            className={cn('flex', 'items-center', 'justify-center', 'mb-2')}
            data-write={write}
            role="img"
        >
            <Avatar name={name} size="xl" src={logo} />
            <Arrow />
            <span
                className={cn(
                    'bg-muted',
                    'border',
                    'flex',
                    'gap-1',
                    'h-9',
                    'items-center',
                    'px-2.5',
                    'rounded-full',
                    'text-muted-foreground',
                )}
            >
                <Eye className={cn('size-4')} />
                {write && (
                    <>
                        <span className={cn('font-semibold', 'text-xs')}>
                            +
                        </span>
                        <PenLine className={cn('size-4')} />
                    </>
                )}
            </span>
            <Arrow head={write} right />
            <span
                className={cn(
                    'bg-background',
                    'border',
                    'flex',
                    'items-center',
                    'justify-center',
                    'p-2.5',
                    'rounded-full',
                    'shrink-0',
                    'size-16',
                )}
            >
                <BPLogo className={cn('size-full')} />
            </span>
        </div>
    );
}

/** A short line between the logos, with a head on its outer end. */
function Arrow({ head = true, right }: { head?: boolean; right?: boolean }) {
    return (
        <svg
            aria-hidden
            className={cn('h-4', 'shrink-0', 'text-muted-foreground', 'w-8')}
            fill="none"
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            viewBox="0 0 32 16"
        >
            <path d={right ? 'M2 8h27' : 'M3 8h27'} />
            {head && <path d={right ? 'M24 3l5 5-5 5' : 'M8 3L3 8l5 5'} />}
        </svg>
    );
}

/** The client's site, if any, and where the browser goes back to. */
function ClientOrigin({ request }: { request: OauthRequestOutput }) {
    const { __ } = useI18N();
    const resourceName = useOAuthResourceName();
    return (
        <span className={cn('flex', 'flex-col', 'gap-1', 'items-center')}>
            {request.client.uri && (
                <a
                    className={cn('hover:underline', 'w-fit')}
                    href={request.client.uri}
                    rel="noreferrer noopener"
                    target="_blank"
                >
                    {request.client.uri}
                </a>
            )}
            <span>
                {__('It asks to reach: %s.', resourceName(request.resource))}
            </span>
            <span>
                {__('It will send you back to %s.', request.redirect_host)}
            </span>
        </span>
    );
}

/**
 * The scopes asked for, each in plain words (the raw name for one not
 * known here), to check or uncheck; the base one stays checked, and one
 * that needs another is unchecked for as long as that one is.
 */
function Scopes({
    approved,
    base,
    declined,
    disabled,
    id,
    onChange,
    resource,
    scopes,
}: {
    approved: string[];
    base: string | undefined;
    declined: string[];
    disabled: boolean;
    id: string;
    onChange: (declined: string[]) => void;
    resource: string;
    scopes: string[];
}) {
    const { __ } = useI18N();
    const known: Record<string, { icon: typeof Eye; text: string }> = {
        'mcp:invite': {
            icon: MailPlus,
            text: __('Invite people from outside the workspace by email'),
        },
        'mcp:read': {
            icon: Eye,
            text: __(
                'Read your projects and tasks (with their labels, sprints and milestones), documents, calendars, conversations (except private ones) and notifications.',
            ),
        },
        'mcp:write': {
            icon: PenLine,
            text: __(
                'Also create and update tasks (move, label, plan in milestones and sprints, archive, add sub-tasks), create documents, create and update events and answer invitations, post messages, and mark notifications read, as you.',
            ),
        },
    };
    return (
        <fieldset
            aria-label={__('What the app will be able to do')}
            className={cn('flex', 'flex-col', 'gap-3', 'text-sm')}
            data-resource={resource}
            id={id}
        >
            {scopes.map((scope, i) => {
                const { icon: Icon, text } = known[scope] ?? {
                    icon: KeyRound,
                    text: scope,
                };
                const locked = scope === base;
                const checked = approved.includes(scope);
                const boxId = `${id}-scope-${i}`;
                return (
                    <div
                        className={cn('flex', 'gap-3', 'items-start')}
                        data-granted={checked}
                        data-scope={scope}
                        key={scope}
                    >
                        <Checkbox
                            checked={checked}
                            className={cn('mt-0.5')}
                            disabled={
                                disabled ||
                                locked ||
                                isScopeBlocked(scope, approved)
                            }
                            id={boxId}
                            onCheckedChange={(on) =>
                                onChange(
                                    on === true
                                        ? declined.filter((s) => s !== scope)
                                        : [...declined, scope],
                                )
                            }
                        />
                        <Label
                            className={cn(
                                'font-normal',
                                'gap-3',
                                'items-start',
                                'leading-normal',

                                !checked && 'line-through',
                                !checked && 'text-muted-foreground',
                            )}
                            htmlFor={boxId}
                        >
                            <Icon
                                className={cn(
                                    'mt-0.5',
                                    'shrink-0',
                                    'size-4',
                                    'text-muted-foreground',
                                )}
                            />
                            <span
                                className={cn(
                                    !known[scope] && 'font-mono',
                                    !known[scope] && 'text-xs',
                                )}
                            >
                                {text}
                            </span>
                        </Label>
                    </div>
                );
            })}
            {scopes.some((s) => !approved.includes(s)) && (
                <p className={cn('flex', 'gap-3', 'text-muted-foreground')}>
                    <TriangleAlert
                        className={cn('mt-0.5', 'shrink-0', 'size-4')}
                    />
                    {__(
                        'The app will be told it can’t do what you left unchecked, and some of its features may not work.',
                    )}
                </p>
            )}
        </fieldset>
    );
}

export { OAuthConsent, type IOAuthConsentProps };
