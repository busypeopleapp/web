import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';

import { useCompactPage } from '@busypeople/app/layouts/use-compact-page';
import {
    credentialKey,
    type ICredential,
    isCredentialSet,
    methodKey,
    PROVIDER_CONSOLES,
    providerCredentials,
} from '@busypeople/app/pages/admin/sign-in/credentials';
import { describeError } from '@busypeople/lib/error/describe';
import {
    getServiceError,
    getServiceErrorMessage,
    isServiceError,
} from '@busypeople/lib/error/service.error';
import type {
    SettingsSettingOutput,
    SigninProviderOutput,
} from '@busypeople/server/client/api';
import { Alert, AlertDescription } from '@busypeople/ui/components/alert';
import { Badge } from '@busypeople/ui/components/badge';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@busypeople/ui/components/card';
import { CopyButton } from '@busypeople/ui/components/copy-button';
import {
    Form,
    FormInput,
    FormRootError,
    FormSubmit,
    FormTextarea,
} from '@busypeople/ui/components/form';
import { Label } from '@busypeople/ui/components/label';
import { ProviderLogo } from '@busypeople/ui/components/provider-logo';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import { Switch } from '@busypeople/ui/components/switch';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQuery from '@busypeople/ui/hooks/api/use-query';
import useAPIQueryAll from '@busypeople/ui/hooks/api/use-query-all';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import { cn } from '@busypeople/ui/lib/utils';

import { zodResolver } from '@hookform/resolvers/zod';
import { ExternalLink } from 'lucide-react';
import * as z from 'zod';

const LOGGER = '@busypeople/app/pages/admin/sign-in';

/**
 * Why the server refused a setting's value: its field error (a provider
 * turned on without credentials...), else its details, else its message.
 */
function refusal(error: unknown): null | string {
    const service = getServiceError(error);
    if (!service) return null;
    const field = Object.values(service.fields ?? {}).find((m) => m.length);
    if (field) return field.join(', ');
    if (service.details?.length) return service.details.join(', ');
    return getServiceErrorMessage(error);
}

/**
 * The social sign-in providers of the instance: for each, its switch,
 * whether its credentials are set, the redirect URL to register at the
 * provider, how to set it up there, and its credentials (instance
 * settings of the `auth` category). A provider is offered with both its
 * switch on and its credentials set; workspaces may then turn it off for
 * themselves.
 */
const SignInProviders = () => {
    const { __ } = useI18N();
    const { auth, settings } = useAPI();
    // Read again after a change: the providers' state and the settings.
    const [round, setRound] = useState(0);
    const changed = () => setRound((r) => r + 1);

    useCompactPage({
        description: __(
            'Let members sign in with an account they already have at Google, Apple, Microsoft, LinkedIn or GitHub.',
        ),
        title: __('Sign-in providers'),
    });

    const { data, error } = useAPIQuery(
        () => auth.authProvidersGet(),
        [auth, /* effect dep */ round],
        `${LOGGER}:providers`,
    );
    const { items } = useAPIQueryAll(
        (range) => settings.settingsGet(range, ['auth']),
        [settings, /* effect dep */ round],
        `${LOGGER}:settings`,
    );
    const byKey = useMemo(() => new Map(items.map((s) => [s.key, s])), [items]);

    if (error && !data) {
        return (
            <Alert variant="destructive">
                <AlertDescription>
                    {__('The sign-in providers could not be loaded.')}
                </AlertDescription>
            </Alert>
        );
    }
    if (!data) return <Skeleton className={cn('h-96', 'rounded-xl')} />;

    return (
        <div className={cn('flex', 'flex-col', 'gap-6', 'max-w-3xl')}>
            {data.list.map((provider) => (
                <ProviderCard
                    key={provider.provider}
                    provider={provider}
                    round={round}
                    settings={byKey}
                    onChanged={changed}
                />
            ))}
        </div>
    );
};

interface IProviderCardProps {
    onChanged: () => void;
    provider: SigninProviderOutput;
    /** Bumped when read again: the credentials' form starts over. */
    round: number;
    settings: ReadonlyMap<string, SettingsSettingOutput>;
}

/** One provider: its switch, redirect URL, setup and credentials. */
function ProviderCard({
    onChanged,
    provider,
    round,
    settings,
}: IProviderCardProps) {
    const { __ } = useI18N();
    const { settings: api } = useAPI();
    const { getLogger } = useLogger();
    const [busy, setBusy] = useState(false);
    const [switchError, setSwitchError] = useState<null | string>(null);
    const id = provider.provider;
    const switchId = `sign-in-provider-${id}`;

    const toggle = async (on: boolean) => {
        setBusy(true);
        setSwitchError(null);
        try {
            await api.settingsKeyPatch(methodKey(id), { value: String(on) });
            onChanged();
        } catch (err) {
            getLogger(`${LOGGER}:toggle`).debug(
                'provider switch refused',
                describeError(err),
            );
            setSwitchError(
                refusal(err) ??
                    __('An error occurred while saving the setting.'),
            );
        } finally {
            setBusy(false);
        }
    };

    return (
        <Card data-slot="sign-in-provider">
            <CardHeader>
                <div
                    className={cn(
                        'flex',
                        'flex-wrap',
                        'gap-3',
                        'items-center',
                        'justify-between',
                    )}
                >
                    <div className={cn('flex', 'gap-2', 'items-center')}>
                        <ProviderLogo
                            className={cn('size-5')}
                            provider={provider.provider}
                        />
                        <CardTitle>{provider.name}</CardTitle>
                        {provider.configured ? (
                            <Badge variant="secondary">
                                {__('Credentials set')}
                            </Badge>
                        ) : (
                            <Badge variant="outline">
                                {__('No credentials')}
                            </Badge>
                        )}
                    </div>
                    <Label htmlFor={switchId}>
                        <Switch
                            aria-label={__('Offer %s', provider.name)}
                            checked={provider.enabled}
                            disabled={busy}
                            id={switchId}
                            onCheckedChange={(v) => void toggle(v)}
                        />
                        {provider.enabled ? __('On') : __('Off')}
                    </Label>
                </div>
                <CardDescription>
                    <ProviderSetup id={id} />
                </CardDescription>
            </CardHeader>
            <CardContent className={cn('flex', 'flex-col', 'gap-5')}>
                {switchError && (
                    <Alert variant="destructive">
                        <AlertDescription>{switchError}</AlertDescription>
                    </Alert>
                )}
                <div className={cn('flex', 'flex-col', 'gap-1.5')}>
                    <span className={cn('font-medium', 'text-sm')}>
                        {__('Redirect URL')}
                    </span>
                    <span className={cn('text-muted-foreground', 'text-xs')}>
                        {__('Register this redirect URL at the provider.')}
                    </span>
                    <div className={cn('flex', 'gap-2', 'items-center')}>
                        <code
                            className={cn(
                                'bg-muted',
                                'break-all',
                                'flex-1',
                                'px-2',
                                'py-1.5',
                                'rounded-md',
                                'text-xs',
                            )}
                        >
                            {provider.callback_url}
                        </code>
                        <CopyButton size="sm" value={provider.callback_url} />
                    </div>
                </div>
                <CredentialsForm
                    configured={provider.configured}
                    key={round}
                    provider={id}
                    settings={settings}
                    onSaved={onChanged}
                />
            </CardContent>
        </Card>
    );
}

/** How to get a provider's credentials, with a link to where. */
function ProviderSetup({ id }: { id: string }) {
    const { __ } = useI18N();
    const console = PROVIDER_CONSOLES[id];

    let text: string;
    let link: string;
    switch (id) {
        case 'google':
            text = __(
                'In the Google Cloud console, create an OAuth client ID of type Web application, with the redirect URL under Authorized redirect URIs.',
            );
            link = __('Open the Google Cloud console');
            break;
        case 'apple':
            text = __(
                'In your Apple Developer account, create a Services ID with Sign in with Apple, with the redirect URL under Return URLs; then a Sign in with Apple key: download its .p8 file and note its key ID. Your team ID is at the top right. Apple needs the API served over HTTPS on a public domain.',
            );
            link = __('Open Apple Developer');
            break;
        case 'microsoft':
            text = __(
                'In the Microsoft Entra admin center, register an app for accounts in any organizational directory and personal Microsoft accounts, with the redirect URL (platform Web). Add a client secret, and the optional ID token claims email and xms_edov.',
            );
            link = __('Open the Microsoft Entra admin center');
            break;
        case 'linkedin':
            text = __(
                'In LinkedIn Developers, create an app, request the product Sign In with LinkedIn using OpenID Connect, and add the redirect URL under Authorized redirect URLs.',
            );
            link = __('Open LinkedIn Developers');
            break;
        case 'github':
            text = __(
                'In GitHub, under Settings, Developer settings, OAuth Apps, create an OAuth App with the redirect URL as its authorization callback URL, then generate a client secret.',
            );
            link = __('Open GitHub OAuth Apps');
            break;
        default:
            return null;
    }

    return (
        <>
            {text}{' '}
            {console && (
                <a
                    className={cn(
                        'gap-1',
                        'hover:underline',
                        'inline-flex',
                        'items-center',
                        'text-primary',
                        'underline-offset-4',
                    )}
                    href={console}
                    rel="noreferrer"
                    target="_blank"
                >
                    {link}
                    <ExternalLink aria-hidden className={cn('size-3')} />
                </a>
            )}
        </>
    );
}

interface ICredentialsFormProps {
    /** The server has all of the provider's credentials. */
    configured: boolean;
    onSaved: () => void;
    provider: string;
    settings: ReadonlyMap<string, SettingsSettingOutput>;
}

/**
 * A provider's credentials. A sensitive one is never shown: it says
 * whether it is set, and is typed again to replace it (left empty, it is
 * kept).
 */
function CredentialsForm({
    configured,
    onSaved,
    provider,
    settings,
}: ICredentialsFormProps) {
    const { __ } = useI18N();
    const { settings: api } = useAPI();
    const { getLogger } = useLogger();
    const credentials = providerCredentials(provider);

    const setting = (c: ICredential) =>
        settings.get(credentialKey(provider, c.field));
    const defaults = Object.fromEntries(
        credentials.map((c) => [
            c.field,
            c.sensitive ? '' : (setting(c)?.value ?? ''),
        ]),
    );

    const schema = z.record(z.string(), z.string());
    const form = useForm<Record<string, string>>({
        defaultValues: defaults,
        resolver: zodResolver(schema),
    });

    const label = (c: ICredential) => {
        switch (c.field) {
            case 'client_id':
                return provider === 'apple'
                    ? __('Services ID')
                    : __('Client ID');
            case 'client_secret':
                return __('Client secret');
            case 'team_id':
                return __('Team ID');
            case 'key_id':
                return __('Key ID');
            case 'private_key':
                return __('Private key (.p8)');
            default:
                return c.field;
        }
    };

    const onSubmit = async (values: Record<string, string>) => {
        let saved = false;
        for (const c of credentials) {
            const value = values[c.field] ?? '';
            // A sensitive value left empty is kept; another one unchanged
            // is not sent.
            if (c.sensitive ? value === '' : value === defaults[c.field]) {
                continue;
            }
            try {
                await api.settingsKeyPatch(credentialKey(provider, c.field), {
                    value,
                });
                saved = true;
            } catch (err) {
                getLogger(`${LOGGER}:credentials`).debug('credential refused', {
                    field: c.field,
                    ...describeError(err),
                });
                form.setError(c.field, {
                    message: isServiceError(err)
                        ? (refusal(err) ?? '')
                        : __('An error occurred while saving the setting.'),
                });
                if (saved) onSaved();
                return;
            }
        }
        if (saved) onSaved();
    };

    return (
        <Form
            className={cn('flex', 'flex-col', 'gap-4')}
            form={form}
            onSubmit={onSubmit}
        >
            <FormRootError />
            {credentials.map((c) => {
                const placeholder = c.sensitive
                    ? isCredentialSet(provider, c, configured, settings)
                        ? __('Saved: type a new one to replace it')
                        : __('Not set')
                    : undefined;
                return c.multiline ? (
                    <FormTextarea
                        control={form.control}
                        controlClassName={cn('font-mono', 'text-xs')}
                        key={c.field}
                        label={label(c)}
                        name={c.field}
                        placeholder={placeholder}
                        rows={6}
                    />
                ) : (
                    <FormInput
                        autoComplete="off"
                        control={form.control}
                        ignorePasswordManagers
                        key={c.field}
                        label={label(c)}
                        name={c.field}
                        placeholder={placeholder}
                        type={c.sensitive ? 'password' : 'text'}
                    />
                );
            })}
            <div>
                <FormSubmit disabled={!form.formState.isDirty}>
                    {__('Save the credentials')}
                </FormSubmit>
            </div>
        </Form>
    );
}

export default SignInProviders;
