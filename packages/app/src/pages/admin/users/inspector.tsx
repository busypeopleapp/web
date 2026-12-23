import { useEffect, useMemo, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { useNavigate } from 'react-router';

import { EraseDataDialog } from '@busypeople/app/pages/admin/users/erase-data-dialog';
import { ExportDataDialog } from '@busypeople/app/pages/admin/users/export-data-dialog';
import {
    nameSlugs,
    toUserNamesPatchInputs,
    toUserPatchInput,
    toUserPostInput,
    userCreateFormSchema,
    type UserCreateFormValues,
    userCreateFormValues,
    userEditFormSchema,
    type UserEditFormValues,
    userEditFormValues,
} from '@busypeople/app/pages/admin/users/schema';
import { useNameRefusal } from '@busypeople/app/pages/workspace/members/use-name-refusal';
import { describeError } from '@busypeople/lib/error/describe';
import {
    getServiceError,
    getServiceErrorMessage,
    isInvalidRequestError,
    isLastAdminError,
    isNotFoundError,
    isRateLimitError,
} from '@busypeople/lib/error/service.error';
import { setServiceErrors } from '@busypeople/lib/form/set-service-errors';
import {
    DEFAULT_MEMBER_NAMING,
    type IMemberNaming,
    refusedNameFields,
} from '@busypeople/lib/members/naming';
import {
    DATETIME_FULL,
    formatDateTimeLocalized,
} from '@busypeople/lib/time/format';
import { zWorkspacesPostMemberInput } from '@busypeople/server/zod/zod.gen';
import {
    Alert,
    AlertDescription,
    AlertTitle,
} from '@busypeople/ui/components/alert';
import { Badge } from '@busypeople/ui/components/badge';
import { BotBadge } from '@busypeople/ui/components/bot-badge';
import { Button } from '@busypeople/ui/components/button';
import { Checkbox } from '@busypeople/ui/components/checkbox';
import { FieldGroup } from '@busypeople/ui/components/field';
import {
    Form,
    FormField,
    FormInput,
    FormRootError,
    FormSelect,
    FormSubmit,
} from '@busypeople/ui/components/form';
import { Highlight } from '@busypeople/ui/components/highlight';
import { Input } from '@busypeople/ui/components/input';
import { Label } from '@busypeople/ui/components/label';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import { Switch } from '@busypeople/ui/components/switch';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQuery from '@busypeople/ui/hooks/api/use-query';
import useAPIQueryAll from '@busypeople/ui/hooks/api/use-query-all';
import useAuth from '@busypeople/ui/hooks/auth/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import { cn } from '@busypeople/ui/lib/utils';

import { zodResolver } from '@hookform/resolvers/zod';
import {
    Eraser,
    FolderDown,
    LogOut,
    Plus,
    Save,
    Shield,
    ShieldOff,
    Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import * as z from 'zod';

/** A titled part of the inspector. */
function Section({
    children,
    description,
    title,
}: {
    children: React.ReactNode;
    description?: React.ReactNode;
    title: React.ReactNode;
}) {
    return (
        <section className={cn('flex', 'flex-col', 'gap-4')}>
            <header>
                <h3 className={cn('font-semibold', 'text-sm')}>{title}</h3>
                {description && (
                    <p className={cn('text-muted-foreground', 'text-sm')}>
                        {description}
                    </p>
                )}
            </header>
            {children}
        </section>
    );
}

/** What a creation couldn't do, once the user existed. */
export interface IUserCreation {
    /** Not made an administrator. */
    adminFailed: boolean;
    /** The workspaces it couldn't be added to (names). */
    workspacesFailed: string[];
}

interface IUserInspectorProps {
    /** Just created: what couldn't be done then. */
    creation?: IUserCreation;
    /** What the list was searched for: marked here too. */
    highlight?: string;
    /** The user to change; none: a new one. */
    id: null | string;
    /** Created: its id, and what couldn't be done then. */
    onCreated: (id: string, creation: IUserCreation) => void;
    /** Saved: the list reads it again. */
    onSaved: () => void;
}

/**
 * A user, to change; or a new one, to create: its account (active,
 * administrator, locale, password), its names per scope, and its
 * workspace memberships.
 */
export function UserInspector({
    creation,
    highlight = '',
    id,
    onCreated,
    onSaved,
}: IUserInspectorProps) {
    return id === null ? (
        <NewUser onCreated={onCreated} />
    ) : (
        <ExistingUser
            creation={creation}
            highlight={highlight}
            id={id}
            onSaved={onSaved}
        />
    );
}

/** The heading of the inspector. */
function Heading({
    badges,
    title,
}: {
    badges?: React.ReactNode;
    title: React.ReactNode;
}) {
    const { __ } = useI18N();
    return (
        <div className={cn('flex', 'flex-col', 'gap-1')}>
            <span className={cn('text-muted-foreground', 'text-xs')}>
                {__('User')}
            </span>
            <div className={cn('flex', 'flex-wrap', 'gap-2', 'items-center')}>
                <h2
                    className={cn(
                        'break-all',
                        'font-semibold',
                        'text-lg',
                        'tracking-tight',
                    )}
                >
                    {title}
                </h2>
                {badges}
            </div>
        </div>
    );
}

/** A new user: its email, and whether to make it an administrator. */
function NewUser({
    onCreated,
}: {
    onCreated: (id: string, creation: IUserCreation) => void;
}) {
    const { __, __n } = useI18N();
    const { users: usersApi, workspaces: wsApi } = useAPI();
    const { getLogger } = useLogger();
    const form = useForm<UserCreateFormValues>({
        defaultValues: userCreateFormValues(),
        resolver: zodResolver(userCreateFormSchema),
    });
    const picked = useWatch({ control: form.control, name: 'workspaces' });
    // Every workspace in use, to pick some; narrowed by a filter.
    const { items: workspaces } = useAPIQueryAll(
        (range) => wsApi.workspacesGet(range, undefined, undefined, false),
        [wsApi],
        '@busypeople/app/pages/admin/users/inspector:new-workspaces',
    );
    const [filter, setFilter] = useState('');
    const words = filter.trim().toLowerCase();
    const listed = workspaces
        .filter((w) => !words || w.name.toLowerCase().includes(words))
        .sort((a, b) => a.name.localeCompare(b.name));

    const onSubmit = async (values: UserCreateFormValues) => {
        const logger = getLogger(
            '@busypeople/app/pages/admin/users/inspector:create',
        );
        let userId: string;
        try {
            const res = await usersApi.usersPost(toUserPostInput(values));
            userId = res.data.id;
            logger.info('user created', { id: userId });
        } catch (err) {
            logger.debug('failed to create user', describeError(err));
            const handled = setServiceErrors(form, err, {
                conflict: {
                    field: 'email',
                    message: __('A user with this email already exists.'),
                },
            });
            if (!handled) {
                form.setError('root', {
                    message: __('Failed to create user.'),
                });
            }
            return;
        }
        // The user exists: what fails now is said once it's open, rather
        // than reported as a failed creation.
        const creation: IUserCreation = {
            adminFailed: false,
            workspacesFailed: [],
        };
        if (values.instance_admin) {
            try {
                await usersApi.usersUserIdPatch(userId, {
                    instance_admin: true,
                });
                logger.info('user granted instance admin', { id: userId });
            } catch (err) {
                logger.debug(
                    'user created but granting instance admin failed',
                    { id: userId, ...describeError(err) },
                );
                creation.adminFailed = true;
            }
        }
        for (const workspaceId of values.workspaces) {
            try {
                await wsApi.workspacesAdminIdMembersUserIdPut(
                    workspaceId,
                    userId,
                    {
                        first_name: values.first_name.trim(),
                        last_name: values.last_name.trim(),
                    },
                );
                logger.info('new user added to workspace', {
                    userId,
                    workspaceId,
                });
            } catch (err) {
                logger.debug('user created but adding to a workspace failed', {
                    userId,
                    workspaceId,
                    ...describeError(err),
                });
                creation.workspacesFailed.push(
                    workspaces.find((w) => w.id === workspaceId)?.name ??
                        workspaceId,
                );
            }
        }
        onCreated(userId, creation);
    };

    return (
        <div
            className={cn('flex', 'flex-col', 'gap-5', 'p-5')}
            data-slot="user-inspector"
        >
            <Heading title={__('New user')} />
            <Form
                className={cn('flex', 'flex-col', 'gap-6')}
                form={form}
                onSubmit={onSubmit}
            >
                <FieldGroup>
                    <FormInput
                        control={form.control}
                        description={__('Email address for the new user.')}
                        label={__('Email')}
                        name="email"
                        required
                        type="email"
                    />
                    <FormField
                        control={form.control}
                        description={__(
                            'Administrators can manage all instance settings and users.',
                        )}
                        label={__('Administrator')}
                        name="instance_admin"
                    >
                        {({ field, id, invalid }) => (
                            <div
                                className={cn('flex', 'gap-2', 'items-center')}
                            >
                                <Checkbox
                                    aria-invalid={invalid}
                                    checked={field.value}
                                    id={id}
                                    name={field.name}
                                    onBlur={field.onBlur}
                                    onCheckedChange={(checked) =>
                                        field.onChange(checked === true)
                                    }
                                />
                                <Label htmlFor={id}>
                                    {__('Instance admin')}
                                </Label>
                            </div>
                        )}
                    </FormField>
                </FieldGroup>
                <Section
                    description={__(
                        'Add the new user to workspaces, with the name they’ll have there.',
                    )}
                    title={__('Workspaces')}
                >
                    <FieldGroup>
                        <div className={cn('gap-3', 'grid', 'grid-cols-2')}>
                            <FormInput
                                control={form.control}
                                label={__('First name')}
                                name="first_name"
                                required={picked.length > 0}
                            />
                            <FormInput
                                control={form.control}
                                label={__('Last name')}
                                name="last_name"
                                required={picked.length > 0}
                            />
                        </div>
                        <FormField
                            control={form.control}
                            description={
                                picked.length
                                    ? __n(
                                          '%d workspace picked.',
                                          '%d workspaces picked.',
                                          picked.length,
                                          picked.length,
                                      )
                                    : __('None picked: the user joins none.')
                            }
                            label={__('Workspaces to join')}
                            name="workspaces"
                        >
                            {({ field }) => (
                                <div
                                    className={cn(
                                        'border',
                                        'flex',
                                        'flex-col',
                                        'rounded-md',
                                    )}
                                >
                                    <Input
                                        aria-label={__('Filter workspaces')}
                                        className={cn(
                                            'border-0',
                                            'border-b',
                                            'rounded-b-none',
                                            'shadow-none',
                                        )}
                                        placeholder={__('Filter by name…')}
                                        type="search"
                                        value={filter}
                                        onChange={(e) =>
                                            setFilter(e.target.value)
                                        }
                                    />
                                    <div
                                        className={cn(
                                            'flex',
                                            'flex-col',
                                            'max-h-56',
                                            'overflow-y-auto',
                                            'p-1',
                                        )}
                                    >
                                        {listed.map((w) => {
                                            const on = field.value.includes(
                                                w.id,
                                            );
                                            return (
                                                <Label
                                                    className={cn(
                                                        'cursor-pointer',
                                                        'font-normal',
                                                        'hover:bg-accent',
                                                        'px-2',
                                                        'py-1.5',
                                                        'rounded-sm',
                                                    )}
                                                    key={w.id}
                                                >
                                                    <Checkbox
                                                        checked={on}
                                                        onCheckedChange={(
                                                            checked,
                                                        ) =>
                                                            field.onChange(
                                                                checked === true
                                                                    ? [
                                                                          ...field.value,
                                                                          w.id,
                                                                      ]
                                                                    : field.value.filter(
                                                                          (v) =>
                                                                              v !==
                                                                              w.id,
                                                                      ),
                                                            )
                                                        }
                                                    />
                                                    <Highlight
                                                        query={filter}
                                                        text={w.name}
                                                    />
                                                </Label>
                                            );
                                        })}
                                        {!listed.length && (
                                            <p
                                                className={cn(
                                                    'px-2',
                                                    'py-1.5',
                                                    'text-muted-foreground',
                                                    'text-sm',
                                                )}
                                            >
                                                {__('No workspaces match.')}
                                            </p>
                                        )}
                                    </div>
                                </div>
                            )}
                        </FormField>
                    </FieldGroup>
                </Section>
                <FormRootError />
                <div className={cn('flex', 'gap-2')}>
                    <FormSubmit>
                        <Save className={cn('size-4')} />
                        {form.formState.isSubmitting
                            ? __('Creating...')
                            : __('Create')}
                    </FormSubmit>
                </div>
            </Form>
        </div>
    );
}

/** A user's names on the instance: theirs in a workspace, unless set. */
interface IInstanceNames {
    first_name: string;
    last_name: string;
}

/**
 * The form adding a user to a workspace, with its names there: empty, its
 * instance names, so needed only where the instance has none.
 */
const addSchemaFor = (instance: IInstanceNames) =>
    z
        .object({
            first_name: zWorkspacesPostMemberInput.shape.first_name,
            last_name: zWorkspacesPostMemberInput.shape.last_name,
            workspace: z.string().min(1),
        })
        .superRefine((values, ctx) => {
            for (const field of ['first_name', 'last_name'] as const) {
                if (!values[field].trim() && !instance[field]) {
                    // Reported as a missing value: the error map translates it.
                    ctx.addIssue({
                        code: 'invalid_type',
                        expected: 'string',
                        input: undefined,
                        path: [field],
                    });
                }
            }
        });
type AddValues = z.infer<ReturnType<typeof addSchemaFor>>;

/** An existing user: its account, names and memberships. */
function ExistingUser({
    creation,
    highlight,
    id,
    onSaved,
}: {
    creation?: IUserCreation;
    highlight: string;
    id: string;
    onSaved: () => void;
}) {
    const { __, __n, __p, locale, locales } = useI18N();
    const { user: currentUser } = useAuth();
    const {
        exports: exportsApi,
        users: usersApi,
        workspaces: wsApi,
    } = useAPI();
    const { getLogger } = useLogger();
    const navigate = useNavigate();
    const isSelf = currentUser?.id === id;

    // Bumped to read the user, or its memberships, again.
    const [version, setVersion] = useState(0);
    const [wsVersion, setWsVersion] = useState(0);
    const { data, error, loading } = useAPIQuery(
        () => usersApi.usersUserIdGet(id, true),
        [usersApi, id, version],
        '@busypeople/app/pages/admin/users/inspector:user',
    );
    const {
        data: membershipsData,
        error: membershipsError,
        loading: membershipsLoading,
    } = useAPIQuery(
        () => usersApi.usersUserIdWorkspacesGet(id),
        [usersApi, id, wsVersion],
        '@busypeople/app/pages/admin/users/inspector:memberships',
    );
    // Which names each of its workspaces uses (civility, nickname). A
    // workspace's settings can't be read from the instance's pages (the
    // session isn't one of that workspace): both shown, until the server
    // refuses one the workspace doesn't use, then hidden.
    const [namingBySlug, setNamingBySlug] = useState<
        Record<string, IMemberNaming>
    >({});
    const nameRefused = useNameRefusal();
    // Those in use: nobody can be added to a deleted one.
    const {
        error: allWsError,
        items: allWorkspacesList,
        loading: allWsLoading,
    } = useAPIQueryAll(
        (range) => wsApi.workspacesGet(range, undefined, undefined, false),
        [wsApi],
        '@busypeople/app/pages/admin/users/inspector:workspaces',
    );

    const form = useForm<UserEditFormValues>({
        defaultValues: userEditFormValues(),
        resolver: zodResolver(userEditFormSchema),
    });
    // Fill the form once the user is loaded (and again once saved).
    useEffect(() => {
        if (data) form.reset(userEditFormValues(data));
    }, [data, form]);
    const currentAdmin = useWatch({
        control: form.control,
        name: 'instance_admin',
    });

    // The user's names on the instance: theirs in a workspace, unless set.
    const instanceFirst = data?.names['']?.first_name ?? '';
    const instanceLast = data?.names['']?.last_name ?? '';
    const instanceNames = useMemo(
        () => ({ first_name: instanceFirst, last_name: instanceLast }),
        [instanceFirst, instanceLast],
    );
    const addSchema = useMemo(
        () => addSchemaFor(instanceNames),
        [instanceNames],
    );
    const addForm = useForm<AddValues>({
        defaultValues: { first_name: '', last_name: '', workspace: '' },
        resolver: zodResolver(addSchema),
    });
    const addWsId = useWatch({ control: addForm.control, name: 'workspace' });
    const [actionError, setActionError] = useState<null | string>(null);
    const [mfaError, setMfaError] = useState<null | string>(null);

    // Someone who lost all their second factors: they start over.
    const resetMfa = async () => {
        setMfaError(null);
        try {
            await usersApi.usersUserIdMfaDelete(id);
            getLogger(
                '@busypeople/app/pages/admin/users/inspector:resetMfa',
            ).info('second factors reset', { userId: id });
            setVersion((v) => v + 1);
        } catch (err) {
            getLogger(
                '@busypeople/app/pages/admin/users/inspector:resetMfa',
            ).debug('failed to reset second factors', {
                userId: id,
                ...describeError(err),
            });
            setMfaError(__('Their second factors could not be reset.'));
        }
    };
    // Signed out on every device, in every workspace and outside any (an
    // admin's own current session stays).
    const [sessionsError, setSessionsError] = useState<null | string>(null);
    const signOutEverywhere = async () => {
        const logger = getLogger(
            '@busypeople/app/pages/admin/users/inspector:signOutEverywhere',
        );
        setSessionsError(null);
        try {
            const res = await usersApi.usersUserIdSessionsDelete(id);
            logger.info('sessions ended', {
                ended: res.data.ended,
                userId: id,
            });
            toast.success(
                __n(
                    '%d session ended.',
                    '%d sessions ended.',
                    res.data.ended,
                    res.data.ended,
                ),
            );
        } catch (err) {
            logger.debug('failed to end the sessions', {
                userId: id,
                ...describeError(err),
            });
            setSessionsError(__('Their sessions could not be ended.'));
        }
    };
    // The membership whose data is about to be exported, once confirmed.
    const [exporting, setExporting] = useState<null | {
        id: string;
        name: string;
    }>(null);
    // The membership whose data is about to be erased, once confirmed.
    const [erasing, setErasing] = useState<null | {
        id: string;
        name: string;
    }>(null);

    const initialLoading =
        (loading && !data) ||
        (membershipsLoading && !membershipsData) ||
        (allWsLoading && allWorkspacesList.length === 0);

    if (initialLoading) {
        return (
            <div className={cn('flex', 'flex-col', 'gap-3', 'p-5')}>
                <Skeleton className={cn('h-6', 'w-48')} />
                <Skeleton className={cn('h-48', 'w-full')} />
            </div>
        );
    }
    if (error || membershipsError || allWsError || !data) {
        return (
            <div className={cn('p-5')}>
                <Alert variant="destructive">
                    <AlertTitle>{__('Error')}</AlertTitle>
                    <AlertDescription>
                        {__('Failed to load user.')}
                    </AlertDescription>
                </Alert>
            </div>
        );
    }

    const memberships = membershipsData?.memberships ?? [];
    const memberWsIds = new Set(memberships.map((m) => m.id));
    const availableWorkspaces = allWorkspacesList.filter(
        (ws) => !memberWsIds.has(ws.id),
    );
    const addWsName =
        availableWorkspaces.find((ws) => ws.id === addWsId)?.name ?? '';

    const onAdd = async (values: AddValues) => {
        setActionError(null);
        try {
            await wsApi.workspacesAdminIdMembersUserIdPut(
                values.workspace,
                id,
                {
                    first_name:
                        values.first_name.trim() || instanceNames.first_name,
                    last_name:
                        values.last_name.trim() || instanceNames.last_name,
                },
            );
            getLogger('@busypeople/app/pages/admin/users/inspector:onAdd').info(
                'user added to workspace',
                {
                    userId: id,
                    workspaceId: values.workspace,
                },
            );
            addForm.reset();
            setWsVersion((v) => v + 1);
            // Its names there: a new scope.
            setVersion((v) => v + 1);
        } catch (err: unknown) {
            getLogger(
                '@busypeople/app/pages/admin/users/inspector:onAdd',
            ).debug('failed to add user to workspace', {
                userId: id,
                workspaceId: values.workspace,
                ...describeError(err),
            });
            // Refused for a reason the server says (an email outside the
            // workspace's allowed domains…).
            setActionError(
                isInvalidRequestError(err)
                    ? getServiceErrorMessage(err)
                    : __('Failed to add user to workspace.'),
            );
        }
    };

    const removeFromWorkspace = async (wsId: string) => {
        setActionError(null);
        try {
            await wsApi.workspacesAdminIdMembersUserIdDelete(wsId, id);
            getLogger(
                '@busypeople/app/pages/admin/users/inspector:removeFromWorkspace',
            ).info('user removed from workspace', {
                userId: id,
                workspaceId: wsId,
            });
            setWsVersion((v) => v + 1);
            setVersion((v) => v + 1);
        } catch (err: unknown) {
            getLogger(
                '@busypeople/app/pages/admin/users/inspector:removeFromWorkspace',
            ).debug('failed to remove user from workspace', {
                userId: id,
                workspaceId: wsId,
                ...describeError(err),
            });
            setActionError(__('Failed to remove user from workspace.'));
        }
    };

    // On the member's written request: their data exported from the
    // workspace, the archive the admin's own; written to the admin log.
    const exportData = async (wsId: string) => {
        setActionError(null);
        const logger = getLogger(
            '@busypeople/app/pages/admin/users/inspector:exportData',
        );
        try {
            await exportsApi.exportsAdminIdMembersUserIdPost(wsId, id);
            logger.info('member data export asked', {
                userId: id,
                workspaceId: wsId,
            });
            toast.success(__('The archive is being prepared'), {
                action: {
                    label: __p('navigation-settings', 'My exports'),
                    onClick: () => navigate('/exports'),
                },
                description: __(
                    'It will be in your My exports once ready, and you’ll get an email.',
                ),
            });
        } catch (err: unknown) {
            logger.debug('failed to export member data', {
                userId: id,
                workspaceId: wsId,
                ...describeError(err),
            });
            if (isRateLimitError(err)) {
                setActionError(
                    __(
                        'This member’s data was exported less than an hour ago.',
                    ),
                );
            } else if (isNotFoundError(err)) {
                // No longer a member there: the list read again.
                setActionError(getServiceErrorMessage(err));
                setWsVersion((v) => v + 1);
            } else {
                setActionError(__('Failed to export the member’s data.'));
            }
        }
    };

    // On the member's written request: their data erased from the
    // workspace, the action written to the admin log.
    const eraseData = async (wsId: string) => {
        setActionError(null);
        const logger = getLogger(
            '@busypeople/app/pages/admin/users/inspector:eraseData',
        );
        try {
            await wsApi.workspacesAdminIdMembersUserIdDataDelete(wsId, id);
            logger.info('member data erased from workspace', {
                userId: id,
                workspaceId: wsId,
            });
            setWsVersion((v) => v + 1);
            setVersion((v) => v + 1);
        } catch (err: unknown) {
            logger.debug('failed to erase member data', {
                userId: id,
                workspaceId: wsId,
                ...describeError(err),
            });
            if (isLastAdminError(err)) {
                setActionError(
                    __(
                        'This member is the last admin of the workspace. Make another member an admin first.',
                    ),
                );
            } else if (isNotFoundError(err)) {
                // No longer a member there: the list read again.
                setActionError(getServiceErrorMessage(err));
                setWsVersion((v) => v + 1);
            } else {
                setActionError(__('Failed to erase the member’s data.'));
            }
        }
    };

    const toggleWsAdmin = async (wsId: string, isAdmin: boolean) => {
        setActionError(null);
        try {
            if (isAdmin) {
                await wsApi.workspacesAdminIdAdminsUserIdDelete(wsId, id);
            } else {
                await wsApi.workspacesAdminIdAdminsUserIdPut(wsId, id);
            }
            getLogger(
                '@busypeople/app/pages/admin/users/inspector:toggleWsAdmin',
            ).info('workspace admin status changed', {
                isAdmin: !isAdmin,
                userId: id,
                workspaceId: wsId,
            });
            setWsVersion((v) => v + 1);
        } catch (err: unknown) {
            getLogger(
                '@busypeople/app/pages/admin/users/inspector:toggleWsAdmin',
            ).debug('failed to change workspace admin status', {
                userId: id,
                workspaceId: wsId,
                ...describeError(err),
            });
            setActionError(__('Failed to update workspace admin status.'));
        }
    };

    const onSubmit = async (values: UserEditFormValues) => {
        const logger = getLogger(
            '@busypeople/app/pages/admin/users/inspector:onSubmit',
        );
        const input = toUserPatchInput(values, data);
        const namesInputs = toUserNamesPatchInputs(
            values,
            data,
            (slug) => (slug && namingBySlug[slug]) || DEFAULT_MEMBER_NAMING,
        );
        try {
            if (Object.keys(input).length > 0) {
                await usersApi.usersUserIdPatch(id, input);
            }
            // One workspace at a time: a refusal says which.
            for (const { input: namesInput, slug } of namesInputs) {
                try {
                    await usersApi.usersUserIdNamesWorkspacePatch(
                        id,
                        slug,
                        namesInput,
                    );
                } catch (err) {
                    const index = values.names.findIndex(
                        (n) => n.slug === slug,
                    );
                    if (
                        nameRefused(form, err, {
                            fieldPath: (field) => `names.${index}.${field}`,
                            onRefused: () => {
                                const refused = refusedNameFields(
                                    getServiceError(err)?.fields,
                                );
                                setNamingBySlug((current) => {
                                    const naming =
                                        current[slug] ?? DEFAULT_MEMBER_NAMING;
                                    return {
                                        ...current,
                                        [slug]: {
                                            civility:
                                                naming.civility &&
                                                !refused.includes('title'),
                                            nicknames:
                                                naming.nicknames &&
                                                !refused.includes('nickname'),
                                        },
                                    };
                                });
                            },
                        })
                    ) {
                        return;
                    }
                    throw err;
                }
            }
            if (input.instance_admin !== undefined) {
                logger.info('user instance admin status changed', {
                    id,
                    instanceAdmin: input.instance_admin,
                });
            }
            logger.debug('user updated', {
                id,
                workspaceNamesUpdated: namesInputs.length,
            });
            // Read again: the form starts from what was saved.
            setVersion((v) => v + 1);
            onSaved();
        } catch (err: unknown) {
            logger.debug('failed to save user', {
                id,
                ...describeError(err),
            });
            if (!setServiceErrors(form, err)) {
                form.setError('root', {
                    message: __('Failed to save changes.'),
                });
            }
        }
    };

    // An integration's bot: managed by its integration, nothing to change.
    if (data.kind === 'bot') {
        return (
            <div
                className={cn('flex', 'flex-col', 'gap-6', 'p-5')}
                data-slot="user-inspector"
            >
                <Heading
                    badges={<BotBadge />}
                    title={<Highlight query={highlight} text={data.email} />}
                />
                <Alert>
                    <AlertDescription>
                        {__(
                            'This is the bot of an integration added to a workspace. Its integration manages it: it has no password, can’t be an administrator and can’t be deactivated. Remove the integration from its workspace to remove it.',
                        )}
                    </AlertDescription>
                </Alert>
            </div>
        );
    }

    return (
        <div
            className={cn('flex', 'flex-col', 'gap-6', 'p-5')}
            data-slot="user-inspector"
        >
            <Heading
                badges={
                    <>
                        {data.instance_admin && (
                            <Badge>
                                <Shield className={cn('size-3')} />
                                {__('Admin')}
                            </Badge>
                        )}
                        {!data.active && (
                            <Badge variant="destructive">
                                {__('Inactive')}
                            </Badge>
                        )}
                    </>
                }
                title={<Highlight query={highlight} text={data.email} />}
            />

            {!!creation?.workspacesFailed.length && (
                <Alert variant="warning">
                    <AlertTitle>{__('User created')}</AlertTitle>
                    <AlertDescription>
                        {__(
                            'The user was created, but could not be added to: %s. Add them from Workspaces below.',
                            creation.workspacesFailed.join(', '),
                        )}
                    </AlertDescription>
                </Alert>
            )}
            {creation?.adminFailed && !currentAdmin && (
                <Alert variant="warning">
                    <AlertTitle>{__('User created')}</AlertTitle>
                    <AlertDescription>
                        {__(
                            'The user was created, but could not be made an administrator. Turn on Administrator below to try again.',
                        )}
                    </AlertDescription>
                </Alert>
            )}

            <Form
                className={cn('flex', 'flex-col', 'gap-6')}
                form={form}
                onSubmit={onSubmit}
            >
                <Section
                    description={__('Manage account status, role, and locale.')}
                    title={__('Properties')}
                >
                    <FieldGroup>
                        <FormField
                            control={form.control}
                            description={__(
                                'Deactivated users cannot sign in, and their sessions end.',
                            )}
                            label={__('Active')}
                            name="active"
                        >
                            {({ field, id: fieldId, invalid }) => (
                                <>
                                    <Switch
                                        aria-invalid={invalid}
                                        checked={field.value}
                                        disabled={isSelf}
                                        id={fieldId}
                                        name={field.name}
                                        onBlur={field.onBlur}
                                        onCheckedChange={field.onChange}
                                    />
                                    {isSelf && (
                                        <p
                                            className={cn(
                                                'text-muted-foreground',
                                                'text-xs',
                                            )}
                                        >
                                            {__(
                                                'You cannot deactivate your own account.',
                                            )}
                                        </p>
                                    )}
                                </>
                            )}
                        </FormField>

                        <FormField
                            control={form.control}
                            description={__(
                                'Administrators can manage all instance settings and users.',
                            )}
                            label={__('Administrator')}
                            name="instance_admin"
                        >
                            {({ field, id: fieldId }) =>
                                isSelf ? (
                                    <p
                                        className={cn(
                                            'text-muted-foreground',
                                            'text-xs',
                                        )}
                                    >
                                        {__(
                                            'You cannot revoke your own admin privileges.',
                                        )}
                                    </p>
                                ) : (
                                    <Button
                                        className={cn('w-fit')}
                                        confirmOnClick={{
                                            message: field.value
                                                ? __(
                                                      'This user will no longer be able to manage instance settings and users.',
                                                  )
                                                : __(
                                                      'This user will be able to manage all instance settings and users.',
                                                  ),
                                            title: field.value
                                                ? __(
                                                      'Revoke instance admin privilege?',
                                                  )
                                                : __(
                                                      'Grant instance admin privilege?',
                                                  ),
                                        }}
                                        id={fieldId}
                                        type="button"
                                        variant={
                                            field.value
                                                ? 'destructive'
                                                : 'default'
                                        }
                                        onClick={() =>
                                            field.onChange(!field.value)
                                        }
                                    >
                                        {field.value
                                            ? __('Revoke admin')
                                            : __('Grant admin')}
                                    </Button>
                                )
                            }
                        </FormField>

                        <FormSelect
                            control={form.control}
                            description={__(
                                'Preferred language for this user.',
                            )}
                            label={__('Locale')}
                            name="locale"
                            options={locales.map((l) => ({
                                label: l.name,
                                value: l.code,
                            }))}
                        />

                        <FormInput
                            autoComplete="new-password"
                            control={form.control}
                            description={__(
                                'Leave empty to keep the current password.',
                            )}
                            ignorePasswordManagers
                            label={__('Password')}
                            name="password"
                            placeholder={__('New password')}
                            type="password"
                        />
                    </FieldGroup>
                </Section>

                {nameSlugs(data).map((slug, index) => {
                    // The instance's names: all of them.
                    const naming = (s: string) =>
                        (s && namingBySlug[s]) || DEFAULT_MEMBER_NAMING;
                    const scope =
                        slug === ''
                            ? __('Instance')
                            : // @gettext: %s is the workspace name
                              __(
                                  'In workspace "%s"',
                                  data.workspaces[slug] ?? slug,
                              );
                    return (
                        <Section
                            description={__(
                                'User display name for this scope.',
                            )}
                            key={slug}
                            title={`${__('Names')} — ${scope}`}
                        >
                            <FieldGroup>
                                {naming(slug).civility && (
                                    <FormInput
                                        control={form.control}
                                        label={__('Title')}
                                        name={`names.${index}.title`}
                                        placeholder={__('e.g. Mr., Dr.')}
                                    />
                                )}
                                <FormInput
                                    control={form.control}
                                    label={__('First name')}
                                    name={`names.${index}.first_name`}
                                />
                                <FormInput
                                    control={form.control}
                                    label={__('Middle name')}
                                    name={`names.${index}.middle_name`}
                                />
                                <FormInput
                                    control={form.control}
                                    label={__('Last name')}
                                    name={`names.${index}.last_name`}
                                />
                                {naming(slug).nicknames && (
                                    <FormInput
                                        control={form.control}
                                        label={__('Nickname')}
                                        name={`names.${index}.nickname`}
                                    />
                                )}
                            </FieldGroup>
                        </Section>
                    );
                })}

                <FormRootError />

                <div className={cn('flex', 'gap-2')}>
                    <FormSubmit disabled={!form.formState.isDirty}>
                        <Save className={cn('size-4')} />
                        {form.formState.isSubmitting
                            ? __('Saving...')
                            : __('Save')}
                    </FormSubmit>
                </div>
            </Form>

            <Section
                description={__(
                    'An authenticator app or a security key the user confirms it is them with when signing in.',
                )}
                title={__('Second factors')}
            >
                <div
                    className={cn(
                        'flex',
                        'flex-wrap',
                        'gap-3',
                        'items-center',
                        'justify-between',
                    )}
                >
                    <span className={cn('text-sm')}>
                        {data.mfa_enabled ? __('Set up') : __('None set up')}
                    </span>
                    {data.mfa_enabled && (
                        <Button
                            confirmOnClick={{
                                message: __(
                                    'Their second factors, recovery codes and trusted browsers are removed: they sign in with their password alone, then add a second factor again. Do it only for someone who lost theirs, once you are sure it is them.',
                                ),
                                title: __('Reset their second factors?'),
                            }}
                            size="sm"
                            type="button"
                            variant="destructive"
                            onClick={() => void resetMfa()}
                        >
                            <ShieldOff />
                            {__('Reset second factors')}
                        </Button>
                    )}
                </div>
                {mfaError && (
                    <Alert variant="destructive">
                        <AlertDescription>{mfaError}</AlertDescription>
                    </Alert>
                )}
            </Section>

            <Section
                description={
                    isSelf
                        ? __(
                              'Sign out every device, in every workspace and outside any. This session stays.',
                          )
                        : __(
                              'Sign out every device, in every workspace and outside any. The user gets a mail.',
                          )
                }
                title={__('Sessions')}
            >
                <div>
                    <Button
                        confirmOnClick={{
                            message: isSelf
                                ? __(
                                      'Your other devices will have to sign in again.',
                                  )
                                : __(
                                      'Every device of this user will have to sign in again.',
                                  ),
                            title: __('Sign out everywhere?'),
                        }}
                        size="sm"
                        type="button"
                        variant="destructive"
                        onClick={() => void signOutEverywhere()}
                    >
                        <LogOut />
                        {__('Sign out everywhere')}
                    </Button>
                </div>
                {sessionsError && (
                    <Alert variant="destructive">
                        <AlertDescription>{sessionsError}</AlertDescription>
                    </Alert>
                )}
            </Section>

            <Section
                description={__('Manage workspace memberships for this user.')}
                title={__('Workspaces')}
            >
                <div
                    className={cn(
                        'border',
                        'divide-y',
                        'overflow-hidden',
                        'rounded-lg',
                    )}
                >
                    {memberships.length === 0 && (
                        <div
                            className={cn(
                                'px-4',
                                'py-6',
                                'text-center',
                                'text-muted-foreground',
                                'text-sm',
                            )}
                        >
                            {__('Not a member of any workspace.')}
                        </div>
                    )}
                    {memberships.map((m) => {
                        const wsName = data.workspaces[m.slug] ?? m.slug;
                        return (
                            <div
                                className={cn(
                                    'flex',
                                    'flex-wrap',
                                    'gap-2',
                                    'items-center',
                                    'px-3',
                                    'py-2',
                                    'text-sm',
                                )}
                                key={m.id}
                            >
                                <span
                                    className={cn(
                                        'flex-1',
                                        'min-w-24',
                                        'truncate',
                                    )}
                                >
                                    {wsName}
                                </span>
                                <Button
                                    confirmOnClick={{
                                        message: m.is_admin
                                            ? // @gettext: %s is the workspace name
                                              __(
                                                  'This user will no longer be an administrator of "%s".',
                                                  wsName,
                                              )
                                            : // @gettext: %s is the workspace name
                                              __(
                                                  'This user will become an administrator of "%s".',
                                                  wsName,
                                              ),
                                        title: m.is_admin
                                            ? __('Revoke admin privilege?')
                                            : __('Grant admin privilege?'),
                                    }}
                                    size="sm"
                                    variant={m.is_admin ? 'default' : 'outline'}
                                    onClick={() =>
                                        toggleWsAdmin(m.id, m.is_admin)
                                    }
                                >
                                    <Shield className={cn('size-4')} />
                                    {m.is_admin
                                        ? __('Revoke admin')
                                        : __('Grant admin')}
                                </Button>
                                <Button
                                    size="sm"
                                    variant="ghost"
                                    onClick={() =>
                                        setExporting({ id: m.id, name: wsName })
                                    }
                                >
                                    <FolderDown className={cn('size-4')} />
                                    {__('Export data')}
                                </Button>
                                <Button
                                    size="sm"
                                    variant="ghost"
                                    onClick={() =>
                                        setErasing({ id: m.id, name: wsName })
                                    }
                                >
                                    <Eraser className={cn('size-4')} />
                                    {__('Erase data')}
                                </Button>
                                <Button
                                    aria-label={__('Remove')}
                                    confirmOnClick={{
                                        message:
                                            // @gettext: %s is the workspace name
                                            __(
                                                'This user will lose access to "%s".',
                                                wsName,
                                            ),
                                        title: __('Remove from workspace?'),
                                    }}
                                    size="sm"
                                    variant="ghost"
                                    onClick={() => removeFromWorkspace(m.id)}
                                >
                                    <Trash2
                                        className={cn(
                                            'size-4',
                                            'text-destructive',
                                        )}
                                    />
                                </Button>
                            </div>
                        );
                    })}
                </div>

                {availableWorkspaces.length > 0 && (
                    <Form
                        className={cn('flex', 'flex-col', 'gap-3')}
                        form={addForm}
                        onSubmit={onAdd}
                    >
                        <FormSelect
                            control={addForm.control}
                            label={__('Add to workspace')}
                            name="workspace"
                            options={availableWorkspaces.map((ws) => ({
                                label: ws.name,
                                value: ws.id,
                            }))}
                            placeholder={__('Select a workspace...')}
                            required
                        />
                        <div className={cn('gap-3', 'grid', 'grid-cols-2')}>
                            <FormInput
                                control={addForm.control}
                                label={__('First name')}
                                name="first_name"
                                placeholder={instanceNames.first_name}
                                required={!instanceNames.first_name}
                            />
                            <FormInput
                                control={addForm.control}
                                label={__('Last name')}
                                name="last_name"
                                placeholder={instanceNames.last_name}
                                required={!instanceNames.last_name}
                            />
                        </div>
                        {(instanceNames.first_name ||
                            instanceNames.last_name) && (
                            <p
                                className={cn(
                                    'text-muted-foreground',
                                    'text-sm',
                                )}
                            >
                                {__(
                                    'Leave the names empty to use the ones of the instance.',
                                )}
                            </p>
                        )}
                        <Button
                            className={cn('self-start')}
                            confirmOnClick={{
                                message: addWsName
                                    ? // @gettext: %s is the workspace name
                                      __(
                                          'This user will be added as a member of "%s".',
                                          addWsName,
                                      )
                                    : undefined,
                                title: __('Add to workspace?'),
                            }}
                            type="button"
                            variant="outline"
                            onClick={() => void addForm.handleSubmit(onAdd)()}
                        >
                            <Plus className={cn('size-4')} />
                            {__('Add to workspace')}
                        </Button>
                    </Form>
                )}

                <ExportDataDialog
                    open={!!exporting}
                    workspaceName={exporting?.name ?? ''}
                    onConfirm={() => {
                        if (exporting) void exportData(exporting.id);
                        setExporting(null);
                    }}
                    onOpenChange={(open) => {
                        if (!open) setExporting(null);
                    }}
                />
                <EraseDataDialog
                    open={!!erasing}
                    workspaceName={erasing?.name ?? ''}
                    onConfirm={() => {
                        if (erasing) void eraseData(erasing.id);
                        setErasing(null);
                    }}
                    onOpenChange={(open) => {
                        if (!open) setErasing(null);
                    }}
                />
                {actionError && (
                    <Alert variant="destructive">
                        <AlertDescription>{actionError}</AlertDescription>
                    </Alert>
                )}
            </Section>

            <dl
                className={cn(
                    'border',
                    'gap-x-4',
                    'gap-y-2',
                    'grid',
                    'grid-cols-[auto_minmax(0,1fr)]',
                    'px-4',
                    'py-3',
                    'rounded-lg',
                    'text-sm',
                )}
            >
                <dt className={cn('text-muted-foreground')}>
                    {__('Password')}
                </dt>
                <dd className={cn(!data.password && 'text-destructive')}>
                    {data.password ? __('Password set') : __('No password')}
                </dd>
                <dt className={cn('text-muted-foreground')}>{__('Created')}</dt>
                <dd>
                    {formatDateTimeLocalized(
                        data.created_at,
                        locale,
                        DATETIME_FULL,
                    )}
                </dd>
                <dt className={cn('text-muted-foreground')}>{__('Changed')}</dt>
                <dd>
                    {formatDateTimeLocalized(
                        data.updated_at,
                        locale,
                        DATETIME_FULL,
                    )}
                </dd>
            </dl>
        </div>
    );
}
