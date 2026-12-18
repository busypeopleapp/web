import * as React from 'react';
import { useForm, useWatch } from 'react-hook-form';

import type { ConnectionKind } from '@busypeople/lib/auth/sign-in';
import { describeError } from '@busypeople/lib/error/describe';
import {
    getServiceError,
    isForbiddenError,
    isNotFoundError,
    isPlanLimitError,
    isRateLimitError,
} from '@busypeople/lib/error/service.error';
import { setServiceErrors } from '@busypeople/lib/form/set-service-errors';
import type {
    WorkspacesConnectionOutput,
    WorkspacesConnectionOutputSaml,
    WorkspacesConnectionTestOutput,
} from '@busypeople/server/client/api';
import {
    zWorkspacesPostConnectionInput,
    zWorkspacesPostConnectionTestInput,
} from '@busypeople/server/zod/zod.gen';
import { Alert, AlertDescription } from '@busypeople/ui/components/alert';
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
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@busypeople/ui/components/card';
import {
    Collapsible,
    CollapsibleContent,
    CollapsibleTrigger,
} from '@busypeople/ui/components/collapsible';
import { CopyField } from '@busypeople/ui/components/copy-field';
import {
    Form,
    FormCheckbox,
    FormField,
    FormInput,
    FormRootError,
    FormSubmit,
    FormTextarea,
} from '@busypeople/ui/components/form';
import { InstanceContact } from '@busypeople/ui/components/instance-contact';
import { Label } from '@busypeople/ui/components/label';
import {
    RadioGroup,
    RadioGroupItem,
} from '@busypeople/ui/components/radio-group';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import { Switch } from '@busypeople/ui/components/switch';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQuery from '@busypeople/ui/hooks/api/use-query';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useRateLimitMessage from '@busypeople/ui/hooks/i18n/use-rate-limit-message';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { buttonVariants } from '@busypeople/ui/lib/button';
import { cn } from '@busypeople/ui/lib/utils';

import { zodResolver } from '@hookform/resolvers/zod';
import {
    ChevronDown,
    CircleCheck,
    Download,
    Fingerprint,
    Lock,
    Upload,
} from 'lucide-react';
import * as z from 'zod';

type Connection = WorkspacesConnectionOutput;

const LOGGER = '@busypeople/ui/components/identity-providers';

/** The most identity providers a workspace has (the server's limit). */
const MAX_CONNECTIONS = 10;

const postShape = zWorkspacesPostConnectionInput.shape;
const oidcShape = postShape.oidc.unwrap().unwrap().shape;
const samlShape = postShape.saml.unwrap().unwrap().shape;
const ldapShape = postShape.ldap.unwrap().unwrap().shape;

/** The default LDAP filter finding a user. */
const DEFAULT_LDAP_FILTER = '(mail={email})';

/** What the form says of an LDAP field the server would refuse. */
interface ISchemaMessages {
    /** The URL is not `ldaps://` nor `ldap://`. */
    ldapURL: string;
    /** The filter does not hold `{email}`. */
    userFilter: string;
}

/** Where a SAML identity provider's metadata comes from. */
type MetadataSource = 'url' | 'xml';

// Its kind, name and configuration, trimmed: each kind's fields are
// checked when it is chosen. OpenID Connect: the client secret required
// to create, left empty to keep the current one when changed. SAML: the
// metadata's URL, or its XML; pasted XML is not kept when the
// configuration changes (replaced whole): it is pasted again. LDAP: an
// ldaps:// or ldap:// URL, the service account's password required to
// create (left empty to keep it), a filter with {email}. The server checks
// the rest (the issuer's discovery document, the metadata, the directory).
const formSchema = (connection: Connection | undefined, m: ISchemaMessages) => {
    const create = !connection;
    const keptXml = !!connection?.saml?.has_metadata_xml;
    const keptAttribute = connection?.saml?.email_attribute ?? '';
    // Required: the message of the field's own check.
    const required = z.string().min(1);
    return z
        .object({
            kind: postShape.kind,
            ldap: z.object({
                base_dn: ldapShape.base_dn.trim(),
                bind_dn: ldapShape.bind_dn.trim(),
                bind_password: ldapShape.bind_password.unwrap(),
                ca_cert: ldapShape.ca_cert.unwrap().trim(),
                email_attribute: ldapShape.email_attribute.unwrap().trim(),
                start_tls: z.boolean(),
                url: ldapShape.url.trim(),
                user_filter: ldapShape.user_filter.unwrap().trim(),
            }),
            name: postShape.name.trim().min(1),
            oidc: z.object({
                client_id: oidcShape.client_id.trim(),
                client_secret: z.string().max(2048),
                email_claim: z.string().trim().max(128),
                issuer: oidcShape.issuer.trim(),
            }),
            saml: z.object({
                email_attribute: samlShape.email_attribute.unwrap().trim(),
                metadata_url: samlShape.metadata_url.unwrap().trim(),
                metadata_xml: samlShape.metadata_xml.unwrap(),
                source: z.enum(['url', 'xml']),
            }),
        })
        .superRefine((v, ctx) => {
            const filled = (value: string, path: string[]) => {
                const res = required.safeParse(value);
                if (res.success) return;
                for (const issue of res.error.issues) {
                    ctx.addIssue({
                        code: 'custom',
                        message: issue.message,
                        path,
                    });
                }
            };
            if (v.kind === 'ldap') {
                filled(v.ldap.url, ['ldap', 'url']);
                if (v.ldap.url && !/^ldaps?:\/\//i.test(v.ldap.url)) {
                    ctx.addIssue({
                        code: 'custom',
                        message: m.ldapURL,
                        path: ['ldap', 'url'],
                    });
                }
                filled(v.ldap.bind_dn, ['ldap', 'bind_dn']);
                if (create) {
                    filled(v.ldap.bind_password, ['ldap', 'bind_password']);
                }
                filled(v.ldap.base_dn, ['ldap', 'base_dn']);
                if (
                    v.ldap.user_filter &&
                    !v.ldap.user_filter.includes('{email}')
                ) {
                    ctx.addIssue({
                        code: 'custom',
                        message: m.userFilter,
                        path: ['ldap', 'user_filter'],
                    });
                }
                return;
            }
            if (v.kind === 'oidc') {
                filled(v.oidc.issuer, ['oidc', 'issuer']);
                filled(v.oidc.client_id, ['oidc', 'client_id']);
                if (create)
                    filled(v.oidc.client_secret, ['oidc', 'client_secret']);
                return;
            }
            if (v.saml.source === 'url') {
                filled(v.saml.metadata_url, ['saml', 'metadata_url']);
                return;
            }
            if (
                create ||
                !keptXml ||
                v.saml.email_attribute !== keptAttribute
            ) {
                filled(v.saml.metadata_xml, ['saml', 'metadata_xml']);
            }
        });
};
type Values = z.infer<ReturnType<typeof formSchema>>;

/** An identity provider's SAML configuration, as the API takes it. */
function samlInput(v: Values['saml']) {
    const email_attribute = v.email_attribute || undefined;
    return v.source === 'url'
        ? { email_attribute, metadata_url: v.metadata_url }
        : { email_attribute, metadata_xml: v.metadata_xml };
}

/**
 * An identity provider's LDAP configuration, as the API takes it: the
 * defaults left to the server, an empty service password keeping the
 * current one.
 */
function ldapInput(v: Values['ldap']) {
    return {
        base_dn: v.base_dn,
        bind_dn: v.bind_dn,
        bind_password: v.bind_password || undefined,
        ca_cert: v.ca_cert || undefined,
        email_attribute: v.email_attribute || undefined,
        start_tls: v.start_tls,
        url: v.url,
        user_filter: v.user_filter || undefined,
    };
}

/** The name of a kind of identity provider. */
function kindName(kind: string): string {
    switch (kind) {
        case 'ldap':
            return 'LDAP';
        case 'saml':
            return 'SAML';
        default:
            return 'OpenID Connect';
    }
}

interface IIdentityProvidersProps {
    /** Changes nothing (a read-only workspace): the list only. */
    readOnly?: boolean;
}

/**
 * The workspace's own identity providers (single sign-on, OpenID Connect
 * or SAML), for its admins: each with its switch, what to register at the
 * provider (to copy: the redirect URL; for SAML, the entity ID, the ACS
 * URL and the metadata URL), its configuration, to change or remove; and
 * a form to add one. Added off: it is registered at the provider first,
 * then turned on.
 */
function IdentityProviders({ readOnly = false }: IIdentityProvidersProps) {
    const { __ } = useI18N();
    const { workspaces: api } = useAPI();
    const { workspace } = useWorkspace();
    const workspaceId = workspace?.id;
    const [round, setRound] = React.useState(0);
    const [adding, setAdding] = React.useState(false);
    const refresh = () => setRound((r) => r + 1);

    const { data, error } = useAPIQuery(
        () =>
            workspaceId
                ? api.workspacesConnectionsGet(workspaceId)
                : Promise.resolve({ data: null }),
        [api, workspaceId, /* effect dep */ round],
        LOGGER,
    );

    if (error && !data) {
        return (
            <Alert variant="destructive">
                <AlertDescription>
                    {__('The identity providers could not be loaded.')}
                </AlertDescription>
            </Alert>
        );
    }
    if (!data) return <Skeleton className={cn('h-48', 'rounded-xl')} />;

    const full = data.list.length >= MAX_CONNECTIONS;

    return (
        <div
            className={cn('flex', 'flex-col', 'gap-6')}
            data-slot="identity-providers"
        >
            {data.list.length ? (
                <ul
                    aria-label={__('Identity providers')}
                    className={cn('flex', 'flex-col', 'gap-4')}
                >
                    {data.list.map((connection) => (
                        <ConnectionItem
                            connection={connection}
                            key={connection.id}
                            readOnly={readOnly}
                            onChanged={refresh}
                        />
                    ))}
                </ul>
            ) : (
                <p className={cn('text-muted-foreground', 'text-sm')}>
                    {__('No identity provider yet.')}
                </p>
            )}

            {!readOnly &&
                (adding ? (
                    <Card>
                        <CardHeader>
                            <CardTitle>
                                {__('Add an identity provider')}
                            </CardTitle>
                            <CardDescription>
                                {__(
                                    'Register BusyPeople at your identity provider as an application, then enter what it gives you. It is added turned off: finish registering it there with what this page then shows, and turn it on.',
                                )}
                            </CardDescription>
                        </CardHeader>
                        <CardContent
                            className={cn('flex', 'flex-col', 'gap-6')}
                        >
                            <ConnectionForm
                                onCancel={() => setAdding(false)}
                                onSaved={() => {
                                    setAdding(false);
                                    refresh();
                                }}
                            />
                        </CardContent>
                    </Card>
                ) : (
                    <div className={cn('flex', 'flex-col', 'gap-2')}>
                        <div>
                            <Button
                                disabled={full}
                                type="button"
                                onClick={() => setAdding(true)}
                            >
                                {__('Add an identity provider')}
                            </Button>
                        </div>
                        {full && (
                            <p
                                className={cn(
                                    'text-muted-foreground',
                                    'text-sm',
                                )}
                            >
                                {__(
                                    'A workspace has at most %d identity providers.',
                                    MAX_CONNECTIONS,
                                )}
                            </p>
                        )}
                    </div>
                ))}
        </div>
    );
}

/** What a refusal of the server means here, when it is not on a field. */
function useRefusal() {
    const { __ } = useI18N();
    const rateLimitMessage = useRateLimitMessage();
    return React.useCallback(
        (err: unknown, kind: string): null | string => {
            if (isPlanLimitError(err)) {
                return __(
                    'Your plan doesn’t include single sign-on. Ask your instance administrators to upgrade it.',
                );
            }
            if (isForbiddenError(err)) {
                if (kind === 'ldap') {
                    return __(
                        'LDAP sign-in is turned off on this instance. Ask your instance administrators to turn it on.',
                    );
                }
                return kind === 'saml'
                    ? __(
                          'SAML sign-in is turned off on this instance. Ask your instance administrators to turn it on.',
                      )
                    : __(
                          'Single sign-on is turned off on this instance. Ask your instance administrators to turn it on.',
                      );
            }
            if (isRateLimitError(err)) {
                return rateLimitMessage(err);
            }
            return null;
        },
        [__, rateLimitMessage],
    );
}

interface IConnectionItemProps {
    connection: Connection;
    onChanged: () => void;
    readOnly: boolean;
}

/**
 * One identity provider: its switch, its redirect URL, its configuration,
 * to change or remove.
 */
function ConnectionItem({
    connection,
    onChanged,
    readOnly,
}: IConnectionItemProps) {
    const { __, __p } = useI18N();
    const { workspaces: api } = useAPI();
    const { getLogger } = useLogger();
    const { workspace } = useWorkspace();
    const refusal = useRefusal();
    const [busy, setBusy] = React.useState(false);
    const [editing, setEditing] = React.useState(false);
    const [failure, setFailure] = React.useState<null | {
        message: string;
        plan: boolean;
    }>(null);
    const [turningOff, setTurningOff] = React.useState(false);

    const on = connection.enabled && connection.available;
    const oidc = connection.oidc;
    const saml = connection.saml;
    const ldap = connection.ldap;
    // Where it is: the issuer, the metadata or the directory.
    const location = oidc?.issuer ?? saml?.metadata_url ?? ldap?.url;

    const fail = (err: unknown, fallback: string) => {
        const message =
            refusal(err, connection.kind) ??
            // The configuration refused when turned on (the issuer's
            // discovery document, the SAML metadata unread...): the server
            // says why.
            Object.values(getServiceError(err)?.fields ?? {})
                .flat()
                .join(' ');
        setFailure({
            message: message || fallback,
            plan: isPlanLimitError(err),
        });
    };

    const setEnabled = async (enabled: boolean) => {
        if (!workspace) return;
        setBusy(true);
        setFailure(null);
        try {
            await api.workspacesConnectionsConnectionIdPatch(
                workspace.id,
                connection.id,
                { enabled },
            );
            onChanged();
        } catch (err) {
            getLogger(LOGGER).debug('identity provider not switched', {
                connection: connection.id,
                enabled,
                ...describeError(err),
            });
            if (isNotFoundError(err)) {
                onChanged();
                return;
            }
            fail(
                err,
                enabled
                    ? __('%s could not be turned on.', connection.name)
                    : __('%s could not be turned off.', connection.name),
            );
        } finally {
            setBusy(false);
        }
    };

    const remove = async () => {
        if (!workspace) return;
        setFailure(null);
        try {
            await api.workspacesConnectionsConnectionIdDelete(
                workspace.id,
                connection.id,
            );
        } catch (err) {
            getLogger(LOGGER).debug('identity provider not removed', {
                connection: connection.id,
                ...describeError(err),
            });
            if (!isNotFoundError(err)) {
                fail(err, __('%s could not be removed.', connection.name));
                return;
            }
        }
        onChanged();
    };

    return (
        <li aria-label={connection.name}>
            <Card data-slot="identity-provider">
                <CardHeader>
                    <div
                        className={cn(
                            'flex',
                            'flex-wrap',
                            'gap-2',
                            'items-center',
                            'justify-between',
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
                            <Fingerprint
                                aria-hidden
                                className={cn(
                                    'shrink-0',
                                    'size-5',
                                    'text-muted-foreground',
                                )}
                            />
                            <CardTitle className={cn('truncate')}>
                                {connection.name}
                            </CardTitle>
                            {!connection.available ? (
                                <Badge variant="outline">
                                    <Lock className={cn('size-3')} />
                                    {connection.unavailable_reason ===
                                    'instance'
                                        ? __('Turned off on this instance')
                                        : __('Not in your plan')}
                                </Badge>
                            ) : on ? (
                                <Badge variant="default">
                                    {__p('identity-provider-status', 'On')}
                                </Badge>
                            ) : (
                                <Badge variant="outline">
                                    {__p('identity-provider-status', 'Off')}
                                </Badge>
                            )}
                        </div>
                        <Label className={cn('font-normal')}>
                            <Switch
                                checked={connection.enabled}
                                disabled={
                                    readOnly || busy || !connection.available
                                }
                                onCheckedChange={(next) =>
                                    next
                                        ? void setEnabled(true)
                                        : setTurningOff(true)
                                }
                            />
                            {__('Members sign in with it')}
                        </Label>
                    </div>
                    <CardDescription>
                        {kindName(connection.kind)}
                        {location && (
                            <>
                                {' · '}
                                <span className={cn('break-all')}>
                                    {location}
                                </span>
                            </>
                        )}
                    </CardDescription>
                </CardHeader>
                <CardContent className={cn('flex', 'flex-col', 'gap-4')}>
                    {!connection.available &&
                        (connection.unavailable_reason === 'instance' ? (
                            <Alert>
                                <Lock />
                                <AlertDescription>
                                    {connection.kind === 'ldap'
                                        ? __(
                                              'LDAP sign-in is turned off on this instance: members can’t sign in with it. Ask your instance administrators to turn it on.',
                                          )
                                        : connection.kind === 'saml'
                                          ? __(
                                                'SAML sign-in is turned off on this instance: members can’t sign in with it. Ask your instance administrators to turn it on.',
                                            )
                                          : __(
                                                'Single sign-on is turned off on this instance: members can’t sign in with it. Ask your instance administrators to turn it on.',
                                            )}
                                </AlertDescription>
                            </Alert>
                        ) : (
                            <>
                                <Alert>
                                    <Lock />
                                    <AlertDescription>
                                        {__(
                                            'Your plan doesn’t include single sign-on: members can’t sign in with it. Ask your instance administrators to upgrade it.',
                                        )}
                                    </AlertDescription>
                                </Alert>
                                {!readOnly && <InstanceContact />}
                            </>
                        ))}
                    {failure && (
                        <>
                            <Alert variant="destructive">
                                <AlertDescription>
                                    {failure.message}
                                </AlertDescription>
                            </Alert>
                            {failure.plan && <InstanceContact />}
                        </>
                    )}

                    {ldap ? (
                        <p className={cn('text-muted-foreground', 'text-sm')}>
                            {__(
                                'The directory must be reachable from the BusyPeople server, which connects to it at each sign-in.',
                            )}
                        </p>
                    ) : saml ? (
                        <SamlRegistration
                            acsURL={connection.callback_url}
                            saml={saml}
                        />
                    ) : (
                        <div className={cn('flex', 'flex-col', 'gap-1.5')}>
                            <span className={cn('font-medium', 'text-sm')}>
                                {__('Redirect URL')}
                            </span>
                            <CopyField
                                label={__('Redirect URL')}
                                slot="callback-url"
                                value={connection.callback_url}
                            />
                            <span
                                className={cn(
                                    'text-muted-foreground',
                                    'text-xs',
                                )}
                            >
                                {__(
                                    'Register it at your identity provider as the application’s redirect URL (also called callback or reply URL).',
                                )}
                            </span>
                        </div>
                    )}

                    {editing ? (
                        <ConnectionForm
                            connection={connection}
                            onCancel={() => setEditing(false)}
                            onSaved={() => {
                                setEditing(false);
                                onChanged();
                            }}
                        />
                    ) : ldap ? (
                        <dl
                            className={cn(
                                'gap-x-4',
                                'gap-y-1.5',
                                'grid',
                                'grid-cols-[auto_minmax(0,1fr)]',
                                'text-sm',
                            )}
                        >
                            <dt className={cn('text-muted-foreground')}>
                                {__('Encryption')}
                            </dt>
                            <dd>
                                {ldap.start_tls ? 'StartTLS' : 'LDAPS'}
                                {ldap.has_ca_cert &&
                                    ` · ${__('Private certificate authority')}`}
                            </dd>
                            <dt className={cn('text-muted-foreground')}>
                                {__('Service account')}
                            </dt>
                            <dd className={cn('break-all', 'font-mono')}>
                                {ldap.bind_dn}
                            </dd>
                            <dt className={cn('text-muted-foreground')}>
                                {__('Service account password')}
                            </dt>
                            <dd>
                                {ldap.has_bind_password
                                    ? __p('client-secret', 'Set')
                                    : __p('client-secret', 'Not set')}
                            </dd>
                            <dt className={cn('text-muted-foreground')}>
                                {__('Base DN')}
                            </dt>
                            <dd className={cn('break-all', 'font-mono')}>
                                {ldap.base_dn}
                            </dd>
                            <dt className={cn('text-muted-foreground')}>
                                {__('User filter')}
                            </dt>
                            <dd className={cn('break-all', 'font-mono')}>
                                {ldap.user_filter}
                            </dd>
                            <dt className={cn('text-muted-foreground')}>
                                {__('Email attribute')}
                            </dt>
                            <dd className={cn('font-mono')}>
                                {ldap.email_attribute}
                            </dd>
                        </dl>
                    ) : saml ? (
                        <dl
                            className={cn(
                                'gap-x-4',
                                'gap-y-1.5',
                                'grid',
                                'grid-cols-[auto_minmax(0,1fr)]',
                                'text-sm',
                            )}
                        >
                            <dt className={cn('text-muted-foreground')}>
                                {__('Metadata')}
                            </dt>
                            <dd className={cn('break-all')}>
                                {saml.metadata_url ??
                                    (saml.has_metadata_xml
                                        ? __('Pasted XML')
                                        : __p('client-secret', 'Not set'))}
                            </dd>
                            <dt className={cn('text-muted-foreground')}>
                                {__('Email attribute')}
                            </dt>
                            <dd className={cn('break-all')}>
                                {saml.email_attribute || __('Automatic')}
                            </dd>
                        </dl>
                    ) : (
                        oidc && (
                            <dl
                                className={cn(
                                    'gap-x-4',
                                    'gap-y-1.5',
                                    'grid',
                                    'grid-cols-[auto_minmax(0,1fr)]',
                                    'text-sm',
                                )}
                            >
                                <dt className={cn('text-muted-foreground')}>
                                    {__('Client ID')}
                                </dt>
                                <dd className={cn('break-all', 'font-mono')}>
                                    {oidc.client_id}
                                </dd>
                                <dt className={cn('text-muted-foreground')}>
                                    {__('Client secret')}
                                </dt>
                                <dd>
                                    {oidc.has_client_secret
                                        ? __p('client-secret', 'Set')
                                        : __p('client-secret', 'Not set')}
                                </dd>
                                <dt className={cn('text-muted-foreground')}>
                                    {__('Email claim')}
                                </dt>
                                <dd className={cn('font-mono')}>
                                    {oidc.email_claim}
                                </dd>
                            </dl>
                        )
                    )}

                    {ldap && !editing && (
                        <DirectoryTest connectionId={connection.id} />
                    )}

                    {!readOnly && !editing && (
                        <div className={cn('flex', 'flex-wrap', 'gap-2')}>
                            <Button
                                size="sm"
                                type="button"
                                variant="outline"
                                onClick={() => setEditing(true)}
                            >
                                {__('Edit')}
                            </Button>
                            <Button
                                confirmOnClick={{
                                    message: __(
                                        'The accounts linked at %s are unlinked, and the members signed in with it are signed out.',
                                        connection.name,
                                    ),
                                    title: __('Remove %s?', connection.name),
                                }}
                                size="sm"
                                type="button"
                                variant="outline"
                                onClick={() => void remove()}
                            >
                                {__('Remove')}
                            </Button>
                        </div>
                    )}
                </CardContent>
            </Card>

            <AlertDialog open={turningOff} onOpenChange={setTurningOff}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>
                            {__('Turn off %s?', connection.name)}
                        </AlertDialogTitle>
                        <AlertDialogDescription>
                            {__(
                                'Members signed in with %s are signed out at their next request, and sign in another way.',
                                connection.name,
                            )}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>{__('Cancel')}</AlertDialogCancel>
                        <AlertDialogAction
                            className={cn(
                                buttonVariants({ variant: 'destructive' }),
                            )}
                            onClick={() => {
                                setTurningOff(false);
                                void setEnabled(false);
                            }}
                        >
                            {__('Turn off')}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </li>
    );
}

const testSchema = zWorkspacesPostConnectionTestInput.extend({
    email: z.union([z.literal(''), z.email().max(320)]),
});
type TestValues = z.infer<typeof testSchema>;

/**
 * Tests an LDAP identity provider, on or off: the server reaches the
 * directory over TLS with the service account and finds its base DN; and,
 * given an email, the user of that email (no password checked). Says what
 * failed, or the user found.
 */
function DirectoryTest({ connectionId }: { connectionId: string }) {
    const { __ } = useI18N();
    const rateLimitMessage = useRateLimitMessage();
    const { workspaces: api } = useAPI();
    const { getLogger } = useLogger();
    const { workspace } = useWorkspace();
    // The server's last answer, shown until the next test.
    const [result, setResult] =
        React.useState<null | WorkspacesConnectionTestOutput>(null);
    const form = useForm<TestValues>({
        defaultValues: { email: '' },
        resolver: zodResolver(testSchema),
    });

    const onSubmit = async (values: TestValues) => {
        if (!workspace) return;
        setResult(null);
        try {
            const res = await api.workspacesConnectionsConnectionIdTestPost(
                workspace.id,
                connectionId,
                { email: values.email || undefined },
            );
            setResult(res.data);
        } catch (err) {
            getLogger(LOGGER).debug('directory not tested', {
                connection: connectionId,
                ...describeError(err),
            });
            // The email refused: said on its field.
            if (Object.keys(getServiceError(err)?.fields ?? {}).length) {
                setServiceErrors(form, err);
            } else {
                form.setError('root', {
                    message: isRateLimitError(err)
                        ? rateLimitMessage(err)
                        : __('The directory could not be tested.'),
                });
            }
        }
    };

    const failure = (error: null | string | undefined) => {
        switch (error) {
            case 'unreachable':
                return __(
                    'The directory could not be reached over TLS. Check its URL, its certificate and that the BusyPeople server can reach it.',
                );
            case 'bind':
                return __(
                    'The directory refused the service account. Check its DN and password.',
                );
            case 'base_dn':
                return __('The directory has no such base DN.');
            case 'user_not_found':
                return __(
                    'No single user has this email: none, or several, match the user filter.',
                );
            default:
                return __('The test failed.');
        }
    };

    return (
        <section
            aria-label={__('Test the directory')}
            className={cn('flex', 'flex-col', 'gap-2')}
        >
            <Form
                className={cn(
                    'flex',
                    'flex-col',
                    'gap-2',
                    'sm:flex-row',
                    'sm:items-end',
                )}
                form={form}
                onSubmit={onSubmit}
            >
                <div className={cn('flex-1')}>
                    <FormInput
                        autoComplete="off"
                        control={form.control}
                        label={__('Look up a user (optional)')}
                        name="email"
                        placeholder="john@example.com"
                        type="email"
                    />
                </div>
                <FormSubmit size="sm" variant="outline">
                    {__('Test')}
                </FormSubmit>
            </Form>
            {form.formState.errors.root && (
                <Alert variant="destructive">
                    <AlertDescription>
                        {form.formState.errors.root.message}
                    </AlertDescription>
                </Alert>
            )}
            {result &&
                (result.ok ? (
                    <Alert>
                        <CircleCheck />
                        <AlertDescription
                            className={cn('flex', 'flex-col', 'gap-1')}
                        >
                            <span>{__('The directory answered.')}</span>
                            {result.user && (
                                <span className={cn('break-all')}>
                                    {/* An entry without an email attribute:
                                    said, not an empty name. */}
                                    {result.user.email
                                        ? __(
                                              'User found: %s (%s)',
                                              result.user.email,
                                              result.user.dn,
                                          )
                                        : __(
                                              'User found, no email in the directory (%s)',
                                              result.user.dn,
                                          )}
                                </span>
                            )}
                        </AlertDescription>
                    </Alert>
                ) : (
                    <Alert variant="destructive">
                        <AlertDescription>
                            {failure(result.error)}
                        </AlertDescription>
                    </Alert>
                ))}
        </section>
    );
}

/**
 * What a SAML identity provider registers BusyPeople with: its entity ID,
 * its ACS (reply) URL and its metadata URL (to import, or download), each
 * to copy; and the NameID it must send.
 */
function SamlRegistration({
    acsURL,
    saml,
}: {
    acsURL: string;
    saml: WorkspacesConnectionOutputSaml;
}) {
    const { __ } = useI18N();
    const fields = [
        { label: __('Entity ID'), slot: 'entity-id', value: saml.entity_id },
        { label: __('ACS / Reply URL'), slot: 'acs-url', value: acsURL },
        {
            label: __('Metadata URL'),
            slot: 'sp-metadata-url',
            value: saml.sp_metadata_url,
        },
    ];

    return (
        <section
            aria-label={__('What to register at your identity provider')}
            className={cn('flex', 'flex-col', 'gap-3')}
        >
            <h3 className={cn('font-medium', 'text-sm')}>
                {__('What to register at your identity provider')}
            </h3>
            <p className={cn('text-muted-foreground', 'text-xs')}>
                {__(
                    'Import the metadata URL if your identity provider can, or enter the entity ID and the ACS URL.',
                )}
            </p>
            {fields.map((f) => (
                <div className={cn('flex', 'flex-col', 'gap-1')} key={f.slot}>
                    <span className={cn('text-xs')}>{f.label}</span>
                    <CopyField label={f.label} slot={f.slot} value={f.value} />
                </div>
            ))}
            <div>
                <Button asChild size="sm" variant="outline">
                    <a
                        download
                        href={saml.sp_metadata_url}
                        rel="noreferrer"
                        target="_blank"
                    >
                        <Download aria-hidden />
                        {__('Download the metadata (XML)')}
                    </a>
                </Button>
            </div>
            <p className={cn('text-muted-foreground', 'text-xs')}>
                {__(
                    'Your identity provider must send a persistent or email NameID (not a transient one), and the member’s email.',
                )}
            </p>
        </section>
    );
}

interface IConnectionFormProps {
    /** The identity provider to change; none to add one. */
    connection?: Connection;
    onCancel: () => void;
    onSaved: () => void;
}

/**
 * An identity provider's kind (chosen when added), name and configuration:
 * OpenID Connect (its issuer, client and email claim) or SAML (its
 * metadata, from a URL or pasted, and its email attribute). Added turned
 * off, or changed. An OpenID Connect client secret is never shown: typed
 * again to replace it, left empty to keep it. A SAML configuration is
 * sent only when it changed: replaced whole, its pasted metadata is
 * pasted again.
 */
function ConnectionForm({
    connection,
    onCancel,
    onSaved,
}: IConnectionFormProps) {
    const { __ } = useI18N();
    const { workspaces: api } = useAPI();
    const { getLogger } = useLogger();
    const { workspace } = useWorkspace();
    const refusal = useRefusal();
    const create = !connection;
    const schema = React.useMemo(
        () =>
            formSchema(connection, {
                ldapURL: __('Use an ldaps:// URL, or ldap:// with StartTLS.'),
                userFilter: __('The filter must contain {email}.'),
            }),
        [__, connection],
    );
    const fileRef = React.useRef<HTMLInputElement>(null);
    const saml = connection?.saml;
    const ldap = connection?.ldap;

    const form = useForm<Values>({
        defaultValues: {
            kind:
                connection?.kind === 'saml' || connection?.kind === 'ldap'
                    ? connection.kind
                    : 'oidc',
            ldap: {
                base_dn: ldap?.base_dn ?? '',
                bind_dn: ldap?.bind_dn ?? '',
                bind_password: '',
                ca_cert: '',
                email_attribute: ldap?.email_attribute ?? '',
                start_tls: ldap?.start_tls ?? false,
                url: ldap?.url ?? '',
                user_filter: ldap?.user_filter ?? '',
            },
            name: connection?.name ?? '',
            oidc: {
                client_id: connection?.oidc?.client_id ?? '',
                client_secret: '',
                email_claim: connection?.oidc?.email_claim ?? '',
                issuer: connection?.oidc?.issuer ?? '',
            },
            saml: {
                email_attribute: saml?.email_attribute ?? '',
                metadata_url: saml?.metadata_url ?? '',
                metadata_xml: '',
                source:
                    saml && !saml.metadata_url && saml.has_metadata_xml
                        ? 'xml'
                        : 'url',
            },
        },
        resolver: zodResolver(schema),
    });
    const kind: ConnectionKind = useWatch({
        control: form.control,
        name: 'kind',
    });
    const source: MetadataSource = useWatch({
        control: form.control,
        name: 'saml.source',
    });
    const ldapURL = useWatch({ control: form.control, name: 'ldap.url' });

    // StartTLS follows the URL: required with ldap://, refused with
    // ldaps://.
    React.useEffect(() => {
        const scheme = /^(ldaps?):\/\//i.exec(ldapURL)?.[1]?.toLowerCase();
        if (!scheme) return;
        const startTLS = scheme === 'ldap';
        if (form.getValues('ldap.start_tls') !== startTLS) {
            form.setValue('ldap.start_tls', startTLS, { shouldDirty: true });
        }
    }, [form, ldapURL]);

    // A metadata file read into the field.
    const upload = async (file: File | undefined) => {
        if (!file) return;
        form.setValue('saml.metadata_xml', await file.text(), {
            shouldDirty: true,
            shouldValidate: true,
        });
    };

    const onSubmit = async (values: Values) => {
        if (!workspace) return;
        // Left empty: the server's default claim (email).
        const oidc = {
            ...values.oidc,
            email_claim: values.oidc.email_claim || undefined,
        };
        // Sent when changed, and never without its metadata.
        const samlChanged =
            !!form.formState.dirtyFields.saml &&
            (values.saml.source === 'url' || !!values.saml.metadata_xml);
        // Sent when changed: replaced whole, an empty service password
        // keeping the current one, but not an empty certificate.
        const ldapChanged = !!form.formState.dirtyFields.ldap;
        if (
            values.kind === 'ldap' &&
            ldapChanged &&
            ldap?.has_ca_cert &&
            !values.ldap.ca_cert
        ) {
            form.setError('ldap.ca_cert', {
                message: __(
                    'Paste the certificate again: saving these settings replaces it.',
                ),
            });
            return;
        }
        try {
            if (connection) {
                await api.workspacesConnectionsConnectionIdPatch(
                    workspace.id,
                    connection.id,
                    values.kind === 'ldap'
                        ? {
                              ldap: ldapChanged
                                  ? ldapInput(values.ldap)
                                  : undefined,
                              name: values.name,
                          }
                        : values.kind === 'saml'
                          ? {
                                name: values.name,
                                saml: samlChanged
                                    ? samlInput(values.saml)
                                    : undefined,
                            }
                          : // Replaced whole: an empty client secret keeps
                            // the current one.
                            { name: values.name, oidc },
                );
            } else {
                await api.workspacesConnectionsPost(
                    workspace.id,
                    values.kind === 'ldap'
                        ? {
                              enabled: false,
                              kind: 'ldap',
                              ldap: ldapInput(values.ldap),
                              name: values.name,
                          }
                        : values.kind === 'saml'
                          ? {
                                enabled: false,
                                kind: 'saml',
                                name: values.name,
                                saml: samlInput(values.saml),
                            }
                          : {
                                enabled: false,
                                kind: 'oidc',
                                name: values.name,
                                oidc,
                            },
                );
            }
            onSaved();
        } catch (err) {
            getLogger(LOGGER).debug('identity provider not saved', {
                connection: connection?.id,
                kind: values.kind,
                ...describeError(err),
            });
            const refused = refusal(err, values.kind);
            if (refused) {
                form.setError('root', {
                    message: refused,
                    type: isPlanLimitError(err) ? 'plan' : undefined,
                });
            } else if (!setServiceErrors(form, err)) {
                form.setError('root', {
                    message: __('An error occurred, please try again.'),
                });
            }
        }
    };

    const secretSet = !!connection?.oidc?.has_client_secret;

    return (
        <Form
            className={cn('flex', 'flex-col', 'gap-4')}
            form={form}
            onSubmit={onSubmit}
        >
            <FormRootError />
            {form.formState.errors.root?.type === 'plan' && <InstanceContact />}
            {create && (
                <FormField
                    control={form.control}
                    label={__('Protocol')}
                    name="kind"
                >
                    {({ field, id }) => (
                        <RadioGroup
                            className={cn('flex', 'flex-wrap', 'gap-4')}
                            id={id}
                            value={field.value}
                            onValueChange={field.onChange}
                        >
                            {(['oidc', 'saml', 'ldap'] as const).map((k) => (
                                <div
                                    className={cn(
                                        'flex',
                                        'gap-2',
                                        'items-center',
                                    )}
                                    key={k}
                                >
                                    <RadioGroupItem
                                        id={`${id}-${k}`}
                                        value={k}
                                    />
                                    <Label
                                        className={cn('font-normal')}
                                        htmlFor={`${id}-${k}`}
                                    >
                                        {kindName(k)}
                                    </Label>
                                </div>
                            ))}
                        </RadioGroup>
                    )}
                </FormField>
            )}
            {create && kind !== 'ldap' && <SetupHints key={kind} kind={kind} />}
            <FormInput
                autoComplete="off"
                control={form.control}
                description={__('Shown on the sign-in button.')}
                label={__('Name')}
                name="name"
                placeholder={__('Acme SSO')}
                required
            />
            {kind === 'ldap' ? (
                <>
                    <FormInput
                        autoComplete="off"
                        control={form.control}
                        description={__(
                            'ldaps://host (port 636), or ldap://host (port 389) with StartTLS. Unencrypted LDAP is refused.',
                        )}
                        label={__('Directory URL')}
                        name="ldap.url"
                        placeholder="ldaps://dc1.example.com"
                        required
                    />
                    <FormCheckbox
                        control={form.control}
                        description={__(
                            'Required with ldap://, refused with ldaps://: set from the URL.',
                        )}
                        label={__('Use StartTLS')}
                        labelClassName={cn('font-normal')}
                        name="ldap.start_tls"
                    />
                    <FormTextarea
                        control={form.control}
                        controlClassName={cn('font-mono', 'text-xs')}
                        description={
                            ldap?.has_ca_cert
                                ? __(
                                      'A certificate is set: paste it again when you change these settings, or it is removed.',
                                  )
                                : __(
                                      'The PEM certificate of the private authority that signed the directory’s certificate. Leave empty for a public one.',
                                  )
                        }
                        label={__('Certificate authority (optional)')}
                        name="ldap.ca_cert"
                        placeholder="-----BEGIN CERTIFICATE-----"
                        rows={4}
                    />
                    <FormInput
                        autoComplete="off"
                        control={form.control}
                        description={__(
                            'The DN of the service account that looks the users up.',
                        )}
                        label={__('Service account DN')}
                        name="ldap.bind_dn"
                        placeholder="CN=busypeople,OU=Services,DC=example,DC=com"
                        required
                    />
                    <FormInput
                        autoComplete="off"
                        control={form.control}
                        description={
                            create
                                ? undefined
                                : ldap?.has_bind_password
                                  ? __('Set. Leave empty to keep it.')
                                  : __('Not set.')
                        }
                        ignorePasswordManagers
                        label={__('Service account password')}
                        name="ldap.bind_password"
                        placeholder={
                            create ? undefined : __('Leave empty to keep it')
                        }
                        required={create}
                        type="password"
                    />
                    <FormInput
                        autoComplete="off"
                        control={form.control}
                        description={__('Where the users are searched.')}
                        label={__('Base DN')}
                        name="ldap.base_dn"
                        placeholder="OU=Staff,DC=example,DC=com"
                        required
                    />
                    <FormInput
                        autoComplete="off"
                        control={form.control}
                        description={__(
                            'Must contain {email}. On Active Directory, (&(objectCategory=person)(objectClass=user)(mail={email})(!(userAccountControl:1.2.840.113556.1.4.803:=2))) leaves disabled accounts out.',
                        )}
                        label={__('User filter')}
                        name="ldap.user_filter"
                        placeholder={DEFAULT_LDAP_FILTER}
                    />
                    <FormInput
                        autoComplete="off"
                        control={form.control}
                        description={__(
                            'The attribute holding the member’s email. Leave empty for mail.',
                        )}
                        label={__('Email attribute')}
                        name="ldap.email_attribute"
                        placeholder="mail"
                    />
                </>
            ) : kind === 'oidc' ? (
                <>
                    <FormInput
                        autoComplete="off"
                        control={form.control}
                        description={__(
                            'Its discovery document is read at <issuer>/.well-known/openid-configuration.',
                        )}
                        label={__('Issuer URL')}
                        name="oidc.issuer"
                        placeholder="https://login.microsoftonline.com/<tenant>/v2.0"
                        required
                    />
                    <FormInput
                        autoComplete="off"
                        control={form.control}
                        label={__('Client ID')}
                        name="oidc.client_id"
                        required
                    />
                    <FormInput
                        autoComplete="off"
                        control={form.control}
                        description={
                            create
                                ? undefined
                                : secretSet
                                  ? __('Set. Leave empty to keep it.')
                                  : __('Not set.')
                        }
                        ignorePasswordManagers
                        label={__('Client secret')}
                        name="oidc.client_secret"
                        placeholder={
                            create ? undefined : __('Leave empty to keep it')
                        }
                        required={create}
                        type="password"
                    />
                    <FormInput
                        autoComplete="off"
                        control={form.control}
                        description={__(
                            'The ID token claim holding the member’s email. Leave empty for email.',
                        )}
                        label={__('Email claim')}
                        name="oidc.email_claim"
                        placeholder="email"
                    />
                </>
            ) : (
                <>
                    <FormField
                        control={form.control}
                        label={__('Identity provider metadata')}
                        name="saml.source"
                    >
                        {({ field, id }) => (
                            <RadioGroup
                                className={cn('flex', 'flex-wrap', 'gap-4')}
                                id={id}
                                value={field.value}
                                onValueChange={field.onChange}
                            >
                                {(
                                    [
                                        ['url', __('From its URL')],
                                        ['xml', __('Paste or upload the file')],
                                    ] as const
                                ).map(([value, label]) => (
                                    <div
                                        className={cn(
                                            'flex',
                                            'gap-2',
                                            'items-center',
                                        )}
                                        key={value}
                                    >
                                        <RadioGroupItem
                                            id={`${id}-${value}`}
                                            value={value}
                                        />
                                        <Label
                                            className={cn('font-normal')}
                                            htmlFor={`${id}-${value}`}
                                        >
                                            {label}
                                        </Label>
                                    </div>
                                ))}
                            </RadioGroup>
                        )}
                    </FormField>
                    {source === 'url' ? (
                        <FormInput
                            autoComplete="off"
                            control={form.control}
                            description={__(
                                'Read again every hour: the provider’s new certificates are taken on their own.',
                            )}
                            label={__('Metadata URL')}
                            name="saml.metadata_url"
                            placeholder="https://login.microsoftonline.com/<tenant>/federationmetadata/2007-06/federationmetadata.xml?appid=<app>"
                            required
                        />
                    ) : (
                        <div className={cn('flex', 'flex-col', 'gap-2')}>
                            <FormTextarea
                                control={form.control}
                                controlClassName={cn('font-mono', 'text-xs')}
                                description={
                                    saml?.has_metadata_xml
                                        ? __(
                                              'Its metadata was pasted. Paste it again to change the email attribute; leave empty to keep it otherwise.',
                                          )
                                        : undefined
                                }
                                label={__('Metadata (XML)')}
                                name="saml.metadata_xml"
                                placeholder={'<EntityDescriptor …>'}
                                required={!saml?.has_metadata_xml}
                                rows={6}
                            />
                            <input
                                accept=".xml,application/xml,text/xml"
                                aria-label={__('Metadata file')}
                                className={cn('hidden')}
                                ref={fileRef}
                                type="file"
                                onChange={(e) => {
                                    void upload(e.target.files?.[0]);
                                    e.target.value = '';
                                }}
                            />
                            <div>
                                <Button
                                    size="sm"
                                    type="button"
                                    variant="outline"
                                    onClick={() => fileRef.current?.click()}
                                >
                                    <Upload aria-hidden />
                                    {__('Upload a file')}
                                </Button>
                            </div>
                        </div>
                    )}
                    <FormInput
                        autoComplete="off"
                        control={form.control}
                        description={__(
                            'The assertion attribute holding the member’s email. Leave empty to look for email, mail and the emailaddress claim, then an email NameID.',
                        )}
                        label={__('Email attribute')}
                        name="saml.email_attribute"
                    />
                </>
            )}
            <div className={cn('flex', 'flex-wrap', 'gap-2')}>
                <FormSubmit>{create ? __('Add') : __('Save')}</FormSubmit>
                <Button type="button" variant="ghost" onClick={onCancel}>
                    {__('Cancel')}
                </Button>
            </div>
        </Form>
    );
}

/** Where some common identity providers give what the form asks for. */
function SetupHints({ kind }: { kind: Exclude<ConnectionKind, 'ldap'> }) {
    const { __ } = useI18N();
    const [open, setOpen] = React.useState(false);

    const hints: { example?: string; name: string; text: string }[] =
        kind === 'saml'
            ? [
                  {
                      example:
                          'https://<adfs>/FederationMetadata/2007-06/FederationMetadata.xml',
                      name: 'ADFS',
                      text: __(
                          'Add a Relying Party Trust from the metadata URL this page shows once the provider is added. Its own metadata URL:',
                      ),
                  },
                  {
                      example:
                          'https://login.microsoftonline.com/<tenant>/federationmetadata/2007-06/federationmetadata.xml?appid=<app>',
                      name: 'Microsoft Entra ID',
                      text: __(
                          'Enterprise applications, New application, Create your own application, then Single sign-on: SAML. Use its App Federation Metadata Url:',
                      ),
                  },
                  {
                      example:
                          'https://<your-domain>.okta.com/app/<app>/sso/saml/metadata',
                      name: 'Okta',
                      text: __(
                          'Applications, Create App Integration: SAML 2.0. Use its Metadata URL (Sign On tab):',
                      ),
                  },
                  {
                      name: 'Google Workspace',
                      text: __(
                          'Admin console, Apps, Web and mobile apps, Add custom SAML app: download the IdP metadata, then paste or upload it here.',
                      ),
                  },
                  {
                      example:
                          'https://<host>/realms/<realm>/protocol/saml/descriptor',
                      name: 'Keycloak',
                      text: __(
                          'Clients, Import client, from the metadata URL this page shows once the provider is added. The realm’s metadata URL:',
                      ),
                  },
              ]
            : [
                  {
                      example:
                          'https://login.microsoftonline.com/<tenant>/v2.0',
                      name: 'Microsoft Entra ID',
                      text: __(
                          'App registrations, New registration: a Web redirect URI, then a client secret under Certificates & secrets. <tenant> is the directory (tenant) ID.',
                      ),
                  },
                  {
                      example: 'https://<your-domain>.okta.com',
                      name: 'Okta',
                      text: __(
                          'Applications, Create App Integration: OIDC, Web Application, with the redirect URL as sign-in redirect URI.',
                      ),
                  },
                  {
                      example: 'https://accounts.google.com',
                      name: 'Google Workspace',
                      text: __(
                          'Google Cloud console, APIs & Services, Credentials: an OAuth client ID of type Web application, with the redirect URL as authorized redirect URI.',
                      ),
                  },
                  {
                      example: 'https://<host>/realms/<realm>',
                      name: 'Keycloak',
                      text: __(
                          'Clients, Create client: OpenID Connect, Client authentication on, with the redirect URL as valid redirect URI.',
                      ),
                  },
              ];

    return (
        <Collapsible open={open} onOpenChange={setOpen}>
            <CollapsibleTrigger asChild>
                <Button size="sm" type="button" variant="ghost">
                    <ChevronDown
                        aria-hidden
                        className={cn(
                            'transition-transform',
                            open && 'rotate-180',
                        )}
                    />
                    {__('Setup help for common providers')}
                </Button>
            </CollapsibleTrigger>
            <CollapsibleContent>
                <dl className={cn('flex', 'flex-col', 'gap-3', 'pt-2')}>
                    {hints.map((h) => (
                        <div
                            className={cn('flex', 'flex-col', 'gap-0.5')}
                            key={h.name}
                        >
                            <dt className={cn('font-medium', 'text-sm')}>
                                {h.name}
                            </dt>
                            <dd
                                className={cn(
                                    'text-muted-foreground',
                                    'text-sm',
                                )}
                            >
                                {h.text}
                            </dd>
                            {h.example && (
                                <dd>
                                    <code
                                        className={cn(
                                            'bg-muted',
                                            'break-all',
                                            'px-1.5',
                                            'py-0.5',
                                            'rounded',
                                            'text-xs',
                                        )}
                                    >
                                        {h.example}
                                    </code>
                                </dd>
                            )}
                        </div>
                    ))}
                </dl>
            </CollapsibleContent>
        </Collapsible>
    );
}

export { IdentityProviders, type IIdentityProvidersProps };
