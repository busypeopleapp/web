import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';

import { intWithin } from '@busypeople/app/pages/workspace/settings/format';
import {
    ALLOWED_EMAIL_DOMAINS,
    DEFAULT_LOCALE,
    NAMING_KEYS,
    PASSWORD_METHOD,
    SIGN_IN_METHOD_PREFIX,
    signInProviderOf,
    TIME_ZONE,
} from '@busypeople/app/pages/workspace/settings/setting-keys';
import { connectionIdOf, providerName } from '@busypeople/lib/auth/sign-in';
import { parseDomains } from '@busypeople/lib/domains/list';
import { describeError } from '@busypeople/lib/error/describe';
import {
    getServiceError,
    getServiceErrorCode,
    isMfaNotSetUpError,
    isPasswordOffRefusedError,
    isSelfExcludedError,
} from '@busypeople/lib/error/service.error';
import { MCP_ENABLED_KEY } from '@busypeople/lib/mcp/access';
import {
    DATETIME_FULL,
    formatDateTimeLocalized,
} from '@busypeople/lib/time/format';
import type {
    WorkspacesWorkspaceSettingsOutput,
    WorkspacesWorkspaceSettingOutput,
} from '@busypeople/server/client/api';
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
import { DomainsInput } from '@busypeople/ui/components/domains-input';
import {
    Form,
    FormField,
    FormRootError,
    FormSubmit,
} from '@busypeople/ui/components/form';
import { Highlight } from '@busypeople/ui/components/highlight';
import { Input } from '@busypeople/ui/components/input';
import { InstanceContact } from '@busypeople/ui/components/instance-contact';
import { Label } from '@busypeople/ui/components/label';
import { MCPAccess } from '@busypeople/ui/components/mcp-access';
import { ProviderLogo } from '@busypeople/ui/components/provider-logo';
import { ReadOnlyNote } from '@busypeople/ui/components/read-only-note';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@busypeople/ui/components/select';
import { Switch } from '@busypeople/ui/components/switch';
import { TimeZonePicker } from '@busypeople/ui/components/time-zone-picker';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAuth from '@busypeople/ui/hooks/auth/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import useWorkspaceState from '@busypeople/ui/hooks/workspace/use-state';
import { buttonVariants } from '@busypeople/ui/lib/button';
import { cn } from '@busypeople/ui/lib/utils';

import { zodResolver } from '@hookform/resolvers/zod';
import { Lock, RotateCcw, TriangleAlert } from 'lucide-react';
import * as z from 'zod';

type Setting = WorkspacesWorkspaceSettingOutput;

interface IInspectorProps {
    /** Its category's title. */
    category?: string;
    /** Changes it (a workspace admin); else read only. */
    editable: boolean;
    /** The title of the plan feature it needs, when not included. */
    featureTitle?: string;
    /** What the list was searched for: marked here too. */
    highlight?: string;
    /** Saved: the settings as the server returned them. */
    onSaved: (settings: WorkspacesWorkspaceSettingsOutput) => void;
    setting: Setting;
}

/**
 * One workspace setting, to read and change: what it does, its value
 * (bounded, and capped by the plan), then its details. Locked when the
 * plan leaves its feature out.
 */
export function WorkspaceSettingInspector({
    category,
    editable,
    featureTitle,
    highlight = '',
    onSaved,
    setting,
}: IInspectorProps) {
    const { __, __n, __p, locale, locales } = useI18N();
    const { workspaces: api } = useAPI();
    const { signIn, workspace } = useWorkspace();
    const { session } = useAuth();
    const { getLogger } = useLogger();
    const locked = !setting.available;
    // Turned off on the instance (a sign-in provider), not by the plan.
    const offOnInstance = locked && setting.unavailable_reason === 'instance';
    // A sign-in method: a provider's, or passwords.
    const method = setting.key.startsWith(SIGN_IN_METHOD_PREFIX)
        ? setting.key.slice(SIGN_IN_METHOD_PREFIX.length)
        : null;
    // Passwords are turned off only from a session opened with one of the
    // workspace's identity providers that can sign in.
    const sessionConnection = connectionIdOf(session?.method);
    const passwordKept =
        setting.key === PASSWORD_METHOD &&
        setting.value === 'true' &&
        !signIn?.connections.some((c) => c.id === sessionConnection);
    // A read-only workspace: settings shown, not changed (the MCP access
    // below stays: AI apps are still approved and revoked).
    const { readOnly } = useWorkspaceState();
    const canEdit = editable && !locked && !readOnly && !passwordKept;
    // Bumped when the value is replaced (reset, default): the control
    // starts again from it.
    const [round, setRound] = useState(0);
    // A change that leaves members out, checked with a dry run: saved once
    // confirmed.
    const [pending, setPending] = useState<null | {
        excluded: number;
        next: null | string;
    }>(null);
    // A sign-in provider turned off: its members are signed out, confirmed
    // first.
    const [turningOff, setTurningOff] = useState(false);
    const domains = setting.format === 'domains';

    const schema = useMemo(
        () =>
            z.object({ value: z.string() }).superRefine(({ value }, ctx) => {
                if (
                    setting.kind === 'int' &&
                    !intWithin(value, setting.min, setting.max)
                ) {
                    ctx.addIssue({
                        code: 'custom',
                        message:
                            setting.min != null && setting.max != null
                                ? __(
                                      'A whole number from %s to %s.',
                                      setting.min,
                                      setting.max,
                                  )
                                : __('A whole number.'),
                        path: ['value'],
                    });
                }
            }),
        [__, setting.kind, setting.max, setting.min],
    );
    const form = useForm<{ value: string }>({
        defaultValues: { value: setting.value },
        resolver: zodResolver(schema),
    });

    const fail = (err: unknown) => {
        getLogger(
            '@busypeople/app/pages/workspace/settings/inspector:save',
        ).debug('failed to save a workspace setting', {
            key: setting.key,
            ...describeError(err),
        });
        // A plan restriction, not a mistake in the value: who to ask is
        // shown under it.
        if (getServiceErrorCode(err) === 'PlanLimit') {
            form.setError('root', {
                message: __(
                    'Your plan doesn’t allow this. Ask your instance administrators to change it.',
                ),
                type: 'plan',
            });
            return;
        }
        // Requiring a second factor of the members, without one.
        if (isMfaNotSetUpError(err)) {
            form.setError('root', {
                message: __(
                    'Add a second factor of your own first (Settings, Security), then require one.',
                ),
            });
            return;
        }
        if (isPasswordOffRefusedError(err)) {
            form.setError('root', {
                message: __(
                    'Sign in with one of the workspace’s identity providers before turning off passwords.',
                ),
            });
            return;
        }
        if (isSelfExcludedError(err)) {
            form.setError('root', {
                message: __('This change would lock you out of the workspace.'),
            });
            return;
        }
        // The value refused (an invalid domain…): said on the field.
        const fieldErrors =
            getServiceError(err)?.fields?.[`settings.${setting.key}`];
        if (fieldErrors?.length) {
            form.setError('value', { message: fieldErrors.join(', ') });
            return;
        }
        form.setError('root', {
            message:
                getServiceError(err)?.message ??
                __('An error occurred while saving the setting.'),
        });
    };

    const commit = async (next: null | string) => {
        if (!workspace) return;
        try {
            const res = await api.workspacesSettingsPatch(workspace.id, {
                settings: { [setting.key]: next },
            });
            onSaved(res.data);
        } catch (err) {
            fail(err);
        }
    };

    const save = async (next: null | string, confirmed = false) => {
        if (!workspace) return;
        // A provider turned off (or back to an off default): asked first.
        const effective = next ?? setting.default;
        if (
            method &&
            method !== 'password' &&
            !confirmed &&
            setting.value === 'true' &&
            effective === 'false'
        ) {
            setTurningOff(true);
            return;
        }
        if (setting.key !== ALLOWED_EMAIL_DOMAINS) return commit(next);
        // Checked first, nothing saved: members it leaves out are told
        // before.
        try {
            const res = await api.workspacesSettingsPatch(
                workspace.id,
                { settings: { [setting.key]: next } },
                true,
            );
            const excluded =
                res.data.list.find((s) => s.key === setting.key)
                    ?.excluded_members ?? 0;
            if (excluded > 0) {
                setPending({ excluded, next });
                return;
            }
        } catch (err) {
            fail(err);
            return;
        }
        await commit(next);
    };

    const shown = (v: string) => {
        if (setting.kind === 'bool') return v === 'true' ? __('On') : __('Off');
        if (domains) return parseDomains(v).join(', ');
        // A language by its name, not its code.
        if (setting.key === DEFAULT_LOCALE) {
            const l = locales.find((x) => x.code === v);
            if (l) return `${l.flag} ${l.localizedName}`;
        }
        return v;
    };

    const control = ({
        field,
        id,
        invalid,
        required,
    }: {
        field: { onChange: (v: string) => void; value: string };
        id: string;
        invalid: boolean;
        required?: boolean;
    }) => {
        if (setting.kind === 'bool') {
            return (
                <Label className={cn('font-normal')}>
                    <Switch
                        checked={field.value === 'true'}
                        disabled={!canEdit}
                        id={id}
                        onCheckedChange={(on) => field.onChange(String(on))}
                    />
                    {shown(field.value)}
                </Label>
            );
        }
        if (setting.key === DEFAULT_LOCALE) {
            return (
                <Select
                    disabled={!canEdit}
                    value={field.value}
                    onValueChange={field.onChange}
                >
                    <SelectTrigger aria-invalid={invalid} id={id}>
                        <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                        {locales.map((l) => (
                            <SelectItem key={l.code} value={l.code}>
                                {l.flag} {l.localizedName}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
            );
        }
        if (domains) {
            return (
                <DomainsInput
                    disabled={!canEdit}
                    id={id}
                    invalid={invalid}
                    value={field.value}
                    onChange={field.onChange}
                />
            );
        }
        if (setting.key === TIME_ZONE) {
            return (
                <TimeZonePicker
                    disabled={!canEdit}
                    invalid={invalid}
                    key={round}
                    value={field.value || null}
                    onValueChange={(zone) => field.onChange(zone ?? '')}
                />
            );
        }
        return (
            <Input
                aria-invalid={invalid}
                disabled={!canEdit}
                id={id}
                inputMode={setting.kind === 'int' ? 'numeric' : undefined}
                max={setting.max ?? undefined}
                min={setting.min ?? undefined}
                required={required}
                type={setting.kind === 'int' ? 'number' : 'text'}
                value={field.value}
                onChange={(e) => field.onChange(e.target.value)}
            />
        );
    };

    const dirty = form.formState.isDirty;

    return (
        <div
            className={cn('flex', 'flex-col', 'gap-5', 'p-5')}
            data-slot="workspace-setting-inspector"
        >
            <div className={cn('flex', 'flex-col', 'gap-1.5')}>
                <div
                    className={cn(
                        'flex',
                        'flex-wrap',
                        'gap-1.5',
                        'items-center',
                        'text-muted-foreground',
                        'text-xs',
                    )}
                >
                    {category && <span>{category}</span>}
                    {category && <span aria-hidden>/</span>}
                    <span className={cn('font-mono')}>
                        <Highlight query={highlight} text={setting.key} />
                    </span>
                </div>
                <div
                    className={cn('flex', 'flex-wrap', 'gap-2', 'items-center')}
                >
                    {signInProviderOf(setting.key) && (
                        <ProviderLogo
                            className={cn('size-5')}
                            provider={signInProviderOf(setting.key) ?? ''}
                        />
                    )}
                    <h2
                        className={cn(
                            'font-semibold',
                            'text-lg',
                            'tracking-tight',
                        )}
                    >
                        <Highlight query={highlight} text={setting.title} />
                    </h2>
                    {locked && (
                        <Badge variant="outline">
                            <Lock className={cn('size-3')} />
                            {offOnInstance
                                ? __('Turned off on this instance')
                                : __('Not in your plan')}
                        </Badge>
                    )}
                </div>
                {setting.description && (
                    <p className={cn('text-muted-foreground', 'text-sm')}>
                        <Highlight
                            query={highlight}
                            text={setting.description}
                        />
                    </p>
                )}
                {NAMING_KEYS.has(setting.key) && (
                    <p className={cn('text-muted-foreground', 'text-sm')}>
                        {__(
                            'Off, they’re hidden everywhere, but not deleted: they come back when it’s turned on again.',
                        )}
                    </p>
                )}
            </div>

            {offOnInstance && (
                <Alert>
                    <Lock />
                    <AlertDescription>
                        {__(
                            'Turned off on this instance: this setting stays off. Ask your instance administrators to turn it on.',
                        )}
                    </AlertDescription>
                </Alert>
            )}
            {passwordKept && editable && (
                <Alert>
                    <Lock />
                    <AlertDescription>
                        {__(
                            'Sign in with one of the workspace’s identity providers before turning off passwords.',
                        )}
                    </AlertDescription>
                </Alert>
            )}
            {setting.key === PASSWORD_METHOD && (
                <p className={cn('text-muted-foreground', 'text-sm')}>
                    {__(
                        'Passwords come back on their own while none of the workspace’s identity providers can sign in.',
                    )}
                </p>
            )}
            {locked && !offOnInstance && (
                <Alert>
                    <Lock />
                    <AlertDescription>
                        {featureTitle
                            ? __(
                                  '%s isn’t included in your plan: this setting stays off. Ask your instance administrators to change it.',
                                  featureTitle,
                              )
                            : __(
                                  'Not included in your plan: this setting stays off.',
                              )}
                    </AlertDescription>
                </Alert>
            )}
            {locked && editable && <InstanceContact />}

            <Form
                className={cn('flex', 'flex-col', 'gap-3')}
                form={form}
                onSubmit={({ value: next }) => save(next.trim())}
            >
                <FormField
                    control={form.control}
                    description={
                        setting.kind === 'int' && setting.plan_max != null
                            ? __(
                                  'Your plan allows up to %s.',
                                  setting.plan_max.toLocaleString(
                                      locale.luxonCode,
                                  ),
                              )
                            : setting.kind === 'int' &&
                                setting.min != null &&
                                setting.max != null
                              ? __(
                                    'From %s to %s.',
                                    setting.min.toLocaleString(
                                        locale.luxonCode,
                                    ),
                                    setting.max.toLocaleString(
                                        locale.luxonCode,
                                    ),
                                )
                              : undefined
                    }
                    label={__('Value')}
                    name="value"
                    required={setting.kind === 'int'}
                >
                    {(props) => control(props)}
                </FormField>
                {/* Members it leaves out, as saved. */}
                {!!setting.excluded_members && (
                    <Alert variant="warning">
                        <TriangleAlert />
                        <AlertDescription>
                            {__n(
                                '%d member can no longer sign in: their email address is outside these domains.',
                                '%d members can no longer sign in: their email addresses are outside these domains.',
                                setting.excluded_members,
                                setting.excluded_members,
                            )}
                        </AlertDescription>
                    </Alert>
                )}
                <FormRootError />
                {form.formState.errors.root?.type === 'plan' && (
                    <InstanceContact />
                )}
                {editable && readOnly && (
                    <ReadOnlyNote className={cn('justify-start', 'px-0')} />
                )}
                {canEdit && (
                    <div className={cn('flex', 'flex-wrap', 'gap-2')}>
                        <FormSubmit disabled={!dirty}>{__('Save')}</FormSubmit>
                        {dirty && (
                            <Button
                                type="button"
                                variant="ghost"
                                onClick={() => {
                                    form.reset();
                                    setRound((r) => r + 1);
                                }}
                            >
                                {__('Cancel')}
                            </Button>
                        )}
                        {setting.customized && !dirty && (
                            <Button
                                type="button"
                                variant="ghost"
                                onClick={() => void save(null)}
                            >
                                <RotateCcw className={cn('size-4')} />
                                {__('Use the default')}
                            </Button>
                        )}
                    </div>
                )}
            </Form>

            <AlertDialog
                open={!!pending}
                onOpenChange={(open) => !open && setPending(null)}
            >
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>
                            {__('Save these domains?')}
                        </AlertDialogTitle>
                        <AlertDialogDescription>
                            {__n(
                                '%d member will no longer be able to sign in.',
                                '%d members will no longer be able to sign in.',
                                pending?.excluded ?? 0,
                                pending?.excluded ?? 0,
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
                                if (!pending) return;
                                setPending(null);
                                void commit(pending.next);
                            }}
                        >
                            {__('Save')}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            <AlertDialog open={turningOff} onOpenChange={setTurningOff}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>
                            {__(
                                'Turn off signing in with %s?',
                                providerName(method ?? ''),
                            )}
                        </AlertDialogTitle>
                        <AlertDialogDescription>
                            {__(
                                'Members signed in with %s are signed out at their next request, and sign in another way.',
                                providerName(method ?? ''),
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
                                void save(form.getValues('value'), true);
                            }}
                        >
                            {__('Turn off')}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            {/* Its URL, once on (as saved), for admins to pass on. */}
            {setting.key === MCP_ENABLED_KEY && !locked && editable && (
                <MCPAccess admin enabled={setting.value === 'true'} />
            )}

            <dl
                className={cn(
                    'border',
                    'gap-x-4',
                    'gap-y-2',
                    'grid',
                    'grid-cols-[auto_minmax(0,1fr)]',
                    // The default is smaller (code): lined up on the text.
                    'items-baseline',
                    'px-4',
                    'py-3',
                    'rounded-lg',
                    'text-sm',
                )}
            >
                <dt className={cn('text-muted-foreground')}>
                    {__p('setting', 'Default')}
                </dt>
                <dd className={cn('break-all', 'font-mono', 'text-xs')}>
                    {setting.default === '' ? (
                        <span className={cn('italic', 'text-muted-foreground')}>
                            {__('Empty')}
                        </span>
                    ) : (
                        shown(setting.default)
                    )}
                </dd>
                <dt className={cn('text-muted-foreground')}>{__('Changed')}</dt>
                <dd>
                    {setting.updated_at
                        ? formatDateTimeLocalized(
                              setting.updated_at,
                              locale,
                              DATETIME_FULL,
                          )
                        : __('Never: default value')}
                </dd>
            </dl>
        </div>
    );
}
