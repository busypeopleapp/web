import { type ReactNode, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';

import {
    ManagedBadge,
    ManagedNotice,
} from '@busypeople/app/pages/admin/managed';
import { FormSection } from '@busypeople/app/pages/admin/storages/form';
import { DeleteWorkspaceDialog } from '@busypeople/app/pages/admin/workspaces/delete-dialog';
import {
    WorkspaceForm,
    WorkspaceStorageSelect,
} from '@busypeople/app/pages/admin/workspaces/form';
import {
    isAssigningStorage,
    keepLocale,
    toWorkspacePatchInput,
    toWorkspacePostInput,
    workspaceFormSchema,
    type WorkspaceFormValues,
    workspaceFormValues,
} from '@busypeople/app/pages/admin/workspaces/schema';
import { WorkspaceStateSection } from '@busypeople/app/pages/admin/workspaces/state-section';
import usePurgeLabel from '@busypeople/app/pages/admin/workspaces/use-purge-label';
import useRefreshWorkspace from '@busypeople/app/pages/admin/workspaces/use-refresh-workspace';
import { describeError } from '@busypeople/lib/error/describe';
import {
    getServiceErrorMessage,
    isSaaSManagedError,
    isServiceError,
} from '@busypeople/lib/error/service.error';
import { setServiceErrors } from '@busypeople/lib/form/set-service-errors';
import { parseWorkspaceState } from '@busypeople/lib/workspaces/state';
import type {
    StoragesStorageOutput,
    WorkspacesWorkspaceOutput,
} from '@busypeople/server/client/api';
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
    AlertDialogTrigger,
} from '@busypeople/ui/components/alert-dialog';
import { Badge } from '@busypeople/ui/components/badge';
import { Button } from '@busypeople/ui/components/button';
import {
    Field,
    FieldDescription,
    FieldGroup,
    FieldTitle,
} from '@busypeople/ui/components/field';
import {
    FormField,
    FormInput,
    FormSubmit,
} from '@busypeople/ui/components/form';
import { Highlight } from '@busypeople/ui/components/highlight';
import { Input } from '@busypeople/ui/components/input';
import useAPI from '@busypeople/ui/hooks/api/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import { cn } from '@busypeople/ui/lib/utils';

import { zodResolver } from '@hookform/resolvers/zod';
import {
    AlertTriangle,
    ArchiveRestore,
    ExternalLink,
    Pencil,
    Save,
    Trash2,
} from 'lucide-react';
import { toast } from 'sonner';

type Workspace = WorkspacesWorkspaceOutput;

interface IWorkspaceInspectorProps {
    /** What the list was searched for: marked here too. */
    highlight?: string;
    /**
     * Changed without leaving the inspector (deleted, its state changed,
     * read again after a refusal): the workspace as it now is.
     */
    onChanged: (workspace: Workspace) => void;
    /** Deleted, restored or refused a restore: the list read again. */
    onReload: () => void;
    /** Created, saved or restored: the workspace as the server returned it. */
    onSaved: (workspace: Workspace) => void;
    plans: { id: string; name: string }[];
    /** How many days a deleted workspace is kept before its purge. */
    purgeDays: number;
    storages: StoragesStorageOutput[];
    /** The workspace to change; none: a new one. */
    workspace: null | Workspace;
}

/**
 * A workspace, to change or delete; or a new one, to create: its name, slug
 * and description, its plan, and its storage (permanent once set). A
 * deleted workspace can't be changed, only restored. One the SaaS manages
 * is only shown: it is changed there.
 */
export function WorkspaceInspector(props: IWorkspaceInspectorProps) {
    if (props.workspace?.deleted_at) {
        return (
            <DeletedWorkspace
                highlight={props.highlight}
                purgeDays={props.purgeDays}
                workspace={props.workspace}
                onChanged={props.onChanged}
                onReload={props.onReload}
                onRestored={props.onSaved}
            />
        );
    }
    if (props.workspace?.managed) {
        return (
            <ManagedWorkspace
                highlight={props.highlight}
                plans={props.plans}
                storages={props.storages}
                workspace={props.workspace}
            />
        );
    }
    return <WorkspaceEditor {...props} />;
}

/** The workspace's address, to open it (its members, its settings). */
function WorkspaceLink({ url }: { url: string }) {
    return (
        <a
            className={cn(
                'flex',
                'gap-1',
                'hover:underline',
                'items-center',
                'self-start',
                'text-muted-foreground',
                'text-sm',
            )}
            href={url}
            rel="noreferrer"
            target="_blank"
        >
            {url.replace(/^https?:\/\//, '')}
            <ExternalLink className={cn('size-3.5')} />
        </a>
    );
}

interface IManagedWorkspaceProps {
    highlight?: string;
    plans: { id: string; name: string }[];
    storages: StoragesStorageOutput[];
    workspace: Workspace;
}

/**
 * A workspace the SaaS selling the instance manages: its fields shown,
 * not changed, and why. Nothing to delete either. Its members and settings
 * stay with its own admins, through its link.
 */
function ManagedWorkspace({
    highlight = '',
    plans,
    storages,
    workspace,
}: IManagedWorkspaceProps) {
    const { __, __p, locales } = useI18N();
    const language = locales.find((l) => l.code === workspace.locale);
    const state = parseWorkspaceState(workspace.state);
    const fields: { label: string; value: ReactNode }[] = [
        { label: __('Name'), value: workspace.name },
        {
            label: __('Slug'),
            value: (
                <Badge className={cn('font-mono')} variant="secondary">
                    {workspace.slug}
                </Badge>
            ),
        },
        {
            label: __('Description'),
            value: workspace.description || (
                <span className={cn('text-muted-foreground')}>
                    {__('No description')}
                </span>
            ),
        },
        // Left out by some routes: not shown rather than wrong.
        ...(workspace.locale
            ? [
                  {
                      label: __('Default language'),
                      value: language
                          ? `${language.flag} ${language.localizedName}`
                          : workspace.locale,
                  },
              ]
            : []),
        {
            label: __('Plan'),
            value: workspace.plan
                ? (plans.find((p) => p.id === workspace.plan)?.name ??
                  workspace.plan)
                : __('No plan'),
        },
        {
            label: __('Storage'),
            value: workspace.storage
                ? (storages.find((s) => s.id === workspace.storage)?.name ??
                  workspace.storage)
                : __('No storage'),
        },
        {
            label: __p('workspace-state', 'State'),
            value:
                state === 'locked'
                    ? __p('workspace-state', 'Locked')
                    : state === 'read_only'
                      ? __p('workspace-state', 'Read-only')
                      : __p('workspace-state', 'Active'),
        },
    ];

    return (
        <div
            className={cn('flex', 'flex-col', 'gap-5', 'p-5')}
            data-managed
            data-slot="workspace-inspector"
        >
            <div className={cn('flex', 'flex-col', 'gap-1')}>
                <span className={cn('text-muted-foreground', 'text-xs')}>
                    {__('Workspace')}
                </span>
                <h2
                    className={cn(
                        'flex',
                        'flex-wrap',
                        'font-semibold',
                        'gap-2',
                        'items-center',
                        'text-lg',
                        'tracking-tight',
                    )}
                >
                    <Highlight query={highlight} text={workspace.name} />
                    <ManagedBadge />
                </h2>
                {workspace.url && <WorkspaceLink url={workspace.url} />}
            </div>

            <ManagedNotice kind="workspace" />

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
                {fields.map(({ label, value }) => (
                    <div className={cn('contents')} key={label}>
                        <dt className={cn('text-muted-foreground')}>{label}</dt>
                        <dd className={cn('wrap-break-word', 'min-w-0')}>
                            {value}
                        </dd>
                    </div>
                ))}
            </dl>
        </div>
    );
}

function WorkspaceEditor({
    highlight = '',
    onChanged,
    onReload,
    onSaved,
    plans,
    purgeDays,
    storages,
    workspace,
}: IWorkspaceInspectorProps) {
    const { __ } = useI18N();
    const [deleteOpen, setDeleteOpen] = useState(false);
    const { workspaces: api } = useAPI();
    const { getLogger } = useLogger();
    const form = useForm<WorkspaceFormValues>({
        defaultValues: workspaceFormValues(workspace ?? undefined),
        resolver: zodResolver(workspaceFormSchema),
    });
    const defaultStorage = storages.find((s) => s.is_default);
    // An existing slug: shown, changed only on purpose (links break).
    const [slugEditing, setSlugEditing] = useState(false);
    // Assigning a storage is permanent: the submit asks first, then submits
    // again once confirmed.
    const [confirmOpen, setConfirmOpen] = useState(false);
    const storageConfirmed = useRef(false);
    const refresh = useRefreshWorkspace(onChanged);

    const onSubmit = async (values: WorkspaceFormValues) => {
        if (
            workspace &&
            isAssigningStorage(values, workspace) &&
            !storageConfirmed.current
        ) {
            setConfirmOpen(true);
            return;
        }
        storageConfirmed.current = false;
        const logger = getLogger(
            '@busypeople/app/pages/admin/workspaces/inspector:onSubmit',
        );
        try {
            let saved: Workspace;
            if (workspace) {
                const payload = toWorkspacePatchInput(values, workspace);
                saved = (await api.workspacesIdPatch(workspace.id, payload))
                    .data;
                logger.debug('workspace updated', {
                    id: workspace.id,
                    planId: payload.plan,
                    planRemoved: payload.remove_plan,
                    storageId: payload.storage,
                });
            } else {
                saved = (
                    await api.workspacesPost(
                        toWorkspacePostInput(values, defaultStorage?.id),
                    )
                ).data;
                logger.info('workspace created', { id: saved.id });
            }
            form.reset(workspaceFormValues(saved));
            setSlugEditing(false);
            onSaved(saved);
        } catch (err) {
            logger.debug('failed to save a workspace', {
                id: workspace?.id,
                ...describeError(err),
            });
            // The SaaS manages it: said in a toast already.
            if (workspace && isSaaSManagedError(err)) {
                await refresh(workspace);
                return;
            }
            const handled = setServiceErrors(form, err, {
                conflict: {
                    field: 'slug',
                    message: __('This slug is already in use.'),
                },
                fields: { no_storage: 'storage', remove_plan: 'plan' },
            });
            if (form.getFieldState('slug').invalid) setSlugEditing(true);
            if (!handled) {
                form.setError('root', {
                    message: workspace
                        ? __('Failed to save changes.')
                        : __('Failed to create workspace.'),
                });
            }
        }
    };

    const slug = workspace ? (
        <FormField
            control={form.control}
            description={__(
                'URL-friendly identifier. Changing this will break existing links.',
            )}
            label={__('Slug')}
            name="slug"
        >
            {({ field, id, invalid }) =>
                slugEditing ? (
                    <div className={cn('flex', 'gap-2', 'items-center')}>
                        <Input {...field} aria-invalid={invalid} id={id} />
                        <Button
                            size="sm"
                            type="button"
                            variant="ghost"
                            onClick={() => {
                                form.resetField('slug');
                                setSlugEditing(false);
                            }}
                        >
                            {__('Cancel')}
                        </Button>
                    </div>
                ) : (
                    <div
                        className={cn(
                            'flex',
                            'flex-wrap',
                            'gap-2',
                            'items-center',
                        )}
                    >
                        <Badge className={cn('font-mono')} variant="secondary">
                            {field.value}
                        </Badge>
                        <Button
                            size="sm"
                            type="button"
                            variant="outline"
                            onClick={() => setSlugEditing(true)}
                        >
                            <Pencil className={cn('size-4')} />
                            {__('Edit')}
                        </Button>
                    </div>
                )
            }
        </FormField>
    ) : (
        <FormInput
            control={form.control}
            description={__(
                'URL-friendly identifier. Leave empty to generate from name.',
            )}
            label={__('Slug')}
            name="slug"
            placeholder={__('auto-generated')}
        />
    );

    return (
        <div
            className={cn('flex', 'flex-col', 'gap-5', 'p-5')}
            data-slot="workspace-inspector"
        >
            <div className={cn('flex', 'flex-col', 'gap-1')}>
                <span className={cn('text-muted-foreground', 'text-xs')}>
                    {__('Workspace')}
                </span>
                <h2
                    className={cn('font-semibold', 'text-lg', 'tracking-tight')}
                >
                    {workspace ? (
                        <Highlight query={highlight} text={workspace.name} />
                    ) : (
                        __('New workspace')
                    )}
                </h2>
                {workspace?.url && <WorkspaceLink url={workspace.url} />}
            </div>

            <WorkspaceForm
                footer={
                    <FormSubmit disabled={!form.formState.isDirty}>
                        <Save className={cn('size-4')} />
                        {form.formState.isSubmitting
                            ? workspace
                                ? __('Saving...')
                                : __('Creating...')
                            : workspace
                              ? __('Save')
                              : __('Create')}
                    </FormSubmit>
                }
                form={form}
                isNew={!workspace}
                plans={plans}
                propertiesDescription={__(
                    'Workspace name, slug, description, and default language.',
                )}
                slug={slug}
                onSubmit={onSubmit}
            >
                <FormSection
                    description={
                        workspace
                            ? __(
                                  'The storage backend assigned to this workspace.',
                              )
                            : __('Choose where this workspace stores its data.')
                    }
                    title={__('Storage')}
                >
                    <FieldGroup>
                        {workspace?.storage ? (
                            <Field>
                                <FieldTitle>{__('Storage backend')}</FieldTitle>
                                <FieldDescription>
                                    {__(
                                        'Storage is sticky once set. Moving data to a different storage requires the migration tool.',
                                    )}
                                </FieldDescription>
                                <Input
                                    disabled
                                    value={
                                        storages.find(
                                            (s) => s.id === workspace.storage,
                                        )?.name ?? workspace.storage
                                    }
                                />
                            </Field>
                        ) : (
                            <>
                                <Alert variant="warning">
                                    <AlertTriangle className={cn('size-4')} />
                                    <AlertTitle>
                                        {workspace
                                            ? __(
                                                  'Assigning storage is permanent',
                                              )
                                            : __(
                                                  'Storage is fixed at creation',
                                              )}
                                    </AlertTitle>
                                    <AlertDescription>
                                        {workspace
                                            ? __(
                                                  'This workspace has no storage yet. Once you assign one and save, it cannot be changed from this page — moving data to a different storage requires the migration tool.',
                                              )
                                            : __(
                                                  'Once the workspace is created, the assigned storage cannot be changed from this page — moving data to a different storage requires the migration tool.',
                                              )}
                                    </AlertDescription>
                                </Alert>
                                <WorkspaceStorageSelect
                                    defaultStorage={
                                        workspace
                                            ? undefined
                                            : defaultStorage?.id
                                    }
                                    description={
                                        workspace
                                            ? __(
                                                  'Pick a storage to assign to this workspace, or leave as "None" to keep it unassigned.',
                                              )
                                            : defaultStorage
                                              ? // @gettext: %s is the default storage name
                                                __(
                                                    'Defaults to the instance default ("%s"). With "None", the workspace takes no files until a storage is assigned to it.',
                                                    defaultStorage.name,
                                                )
                                              : __(
                                                    'No instance default is configured. Left as "None", the workspace takes no files until it has a storage: the first default one set later, or one you assign.',
                                                )
                                    }
                                    form={form}
                                    storages={storages}
                                />
                            </>
                        )}
                    </FieldGroup>
                </FormSection>
            </WorkspaceForm>

            {workspace && (
                <WorkspaceStateSection
                    workspace={workspace}
                    onChanged={onChanged}
                />
            )}

            {workspace && (
                <FormSection
                    description={__(
                        'Its members lose access at once. It can be restored for a while, then everything in it is deleted for good.',
                    )}
                    title={__('Delete workspace')}
                >
                    <div>
                        <Button
                            type="button"
                            variant="destructive"
                            onClick={() => setDeleteOpen(true)}
                        >
                            <Trash2 className={cn('size-4')} />
                            {__('Delete workspace')}
                        </Button>
                    </div>
                    <DeleteWorkspaceDialog
                        open={deleteOpen}
                        purgeDays={purgeDays}
                        workspace={workspace}
                        onDeleted={onReload}
                        onManaged={() => void refresh(workspace)}
                        onOpenChange={setDeleteOpen}
                    />
                </FormSection>
            )}

            <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>
                            {__('Assign storage permanently?')}
                        </AlertDialogTitle>
                        <AlertDialogDescription>
                            {__(
                                'You are about to assign a storage to this workspace. This is permanent — it cannot be changed from this page once saved, and moving data to a different storage requires the migration tool.',
                            )}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>{__('Cancel')}</AlertDialogCancel>
                        <AlertDialogAction
                            onClick={() => {
                                storageConfirmed.current = true;
                                void form.handleSubmit(onSubmit)();
                            }}
                        >
                            {__('Confirm')}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
}

interface IDeletedWorkspaceProps {
    highlight?: string;
    /** Read again after a refusal: the workspace as it now is. */
    onChanged: (workspace: Workspace) => void;
    /** Restored, or a restore refused: the list read again. */
    onReload: () => void;
    /** Restored: the workspace as the server returned it. */
    onRestored: (workspace: Workspace) => void;
    purgeDays: number;
    workspace: Workspace;
}

/**
 * A deleted workspace, waiting for its purge: nothing to change, no link
 * to open it; it can only be restored, but by the SaaS for one it manages.
 */
function DeletedWorkspace({
    highlight = '',
    onChanged,
    onReload,
    onRestored,
    purgeDays,
    workspace,
}: IDeletedWorkspaceProps) {
    const { __, __p } = useI18N();
    const { workspaces: api } = useAPI();
    const { getLogger } = useLogger();
    const purgeLabel = usePurgeLabel(purgeDays);
    const refresh = useRefreshWorkspace(onChanged);

    const restore = async () => {
        const logger = getLogger(
            '@busypeople/app/pages/admin/workspaces/inspector:restore',
        );
        try {
            const restored = (await api.workspacesIdRestorePost(workspace.id))
                .data;
            logger.info('workspace restored', { id: workspace.id });
            toast.success(__('Workspace restored.'));
            onRestored(keepLocale(restored, workspace));
            onReload();
        } catch (err) {
            logger.debug('failed to restore a workspace', {
                id: workspace.id,
                ...describeError(err),
            });
            // The SaaS manages it: said in a toast already.
            if (isSaaSManagedError(err)) {
                await refresh(workspace);
                return;
            }
            // 409: due for the purge; 404: already purged. The server says.
            toast.error(
                isServiceError(err)
                    ? getServiceErrorMessage(err)
                    : __('Failed to restore the workspace.'),
            );
            onReload();
        }
    };

    return (
        <div
            className={cn('flex', 'flex-col', 'gap-5', 'p-5')}
            data-slot="workspace-inspector"
        >
            <div className={cn('flex', 'flex-col', 'gap-1')}>
                <span className={cn('text-muted-foreground', 'text-xs')}>
                    {__('Workspace')}
                </span>
                <h2
                    className={cn(
                        'flex',
                        'flex-wrap',
                        'font-semibold',
                        'gap-2',
                        'items-center',
                        'text-lg',
                        'tracking-tight',
                    )}
                >
                    <Highlight query={highlight} text={workspace.name} />
                    <Badge variant="destructive">
                        {__p('workspace', 'Deleted')}
                    </Badge>
                    {workspace.managed && <ManagedBadge />}
                </h2>
                <Badge
                    className={cn('font-mono', 'self-start')}
                    variant="secondary"
                >
                    {workspace.slug}
                </Badge>
            </div>

            <Alert variant="warning">
                <AlertTriangle className={cn('size-4')} />
                <AlertTitle>{purgeLabel(workspace)}</AlertTitle>
                <AlertDescription>
                    {__(
                        'Its members can no longer use it. Restore it to give it back to them as it was; after its purge, everything in it is deleted for good.',
                    )}
                </AlertDescription>
            </Alert>

            {workspace.managed && <ManagedNotice kind="workspace" />}

            {!workspace.managed && (
                <AlertDialog>
                    <AlertDialogTrigger asChild>
                        <Button className={cn('self-start')} variant="outline">
                            <ArchiveRestore className={cn('size-4')} />
                            {__('Restore workspace')}
                        </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                        <AlertDialogHeader>
                            <AlertDialogTitle>
                                {
                                    // @gettext: %s is the workspace's name
                                    __('Restore %s?', workspace.name)
                                }
                            </AlertDialogTitle>
                            <AlertDialogDescription>
                                {__(
                                    'Its members get it back as it was, with everything in it. They only need to reload the page.',
                                )}
                            </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                            <AlertDialogCancel>
                                {__('Cancel')}
                            </AlertDialogCancel>
                            <AlertDialogAction onClick={() => void restore()}>
                                {__('Restore')}
                            </AlertDialogAction>
                        </AlertDialogFooter>
                    </AlertDialogContent>
                </AlertDialog>
            )}
        </div>
    );
}
