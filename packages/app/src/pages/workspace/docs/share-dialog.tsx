import { useEffect, useState } from 'react';
import { useFieldArray, useForm, useWatch } from 'react-hook-form';

import { useIsWorkspaceAdmin } from '@busypeople/app/layouts/use-workspace-admin';
import { GuestsSettingLink } from '@busypeople/app/pages/workspace/docs/guests-setting-link';
import {
    accessSchema,
    type AccessValues,
    levelSchema,
    type LevelValues,
} from '@busypeople/app/pages/workspace/docs/schema';
import {
    type IPrincipals,
    usePrincipals,
} from '@busypeople/app/pages/workspace/docs/use-principals';
import {
    ACCESS_LEVELS,
    type AccessPrincipal,
    hasAccess,
    holdsSystemFolders,
    type IAccessEntry,
    isEditableEntry,
    MAX_ACCESS_ENTRIES,
    principalKey,
    toAccessInput,
} from '@busypeople/lib/documents/access';
import { describeError } from '@busypeople/lib/error/describe';
import { getServiceError } from '@busypeople/lib/error/service.error';
import { setServiceErrors } from '@busypeople/lib/form/set-service-errors';
import type { DocumentsAccessOutput } from '@busypeople/server/client/api';
import { Alert, AlertDescription } from '@busypeople/ui/components/alert';
import { Badge } from '@busypeople/ui/components/badge';
import { Button } from '@busypeople/ui/components/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@busypeople/ui/components/dialog';
import {
    Form,
    FormRootError,
    FormSelect,
    FormSubmit,
    FormSwitch,
} from '@busypeople/ui/components/form';
import { Input } from '@busypeople/ui/components/input';
import { PageGuests } from '@busypeople/ui/components/page-guests';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import { User } from '@busypeople/ui/components/user';
import { WorkspaceUserPicker } from '@busypeople/ui/components/workspace-user-picker';
import useAPI from '@busypeople/ui/hooks/api/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import {
    useShownMember,
    useMemberDisplayName,
} from '@busypeople/ui/hooks/members/use-member';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import useWorkspaceState from '@busypeople/ui/hooks/workspace/use-state';
import { cn } from '@busypeople/ui/lib/utils';

import { zodResolver } from '@hookform/resolvers/zod';
import {
    Building2,
    Folder,
    type LucideIcon,
    MessageSquare,
    Plus,
    ShieldCheck,
    UserRound,
    UsersRound,
    X,
} from 'lucide-react';

/** The folder or page shared. */
export interface IShareTarget {
    id: string;
    kind: 'document' | 'folder';
    name: string;
    /** Its owners (a page): shown and changed here. */
    owners?: string[];
    /** It sits in a folder, whose access it may inherit. */
    parented: boolean;
    /**
     * `projects`, `project`, `integrations` or `integration` for the
     * system folders.
     */
    system?: string;
}

interface IShareDialogProps {
    /** Names of the folders its inherited entries come from. */
    folderNames: ReadonlyMap<string, string>;
    /** Its access or owners changed. */
    onChanged: () => void;
    onOpenChange: (open: boolean) => void;
    open: boolean;
    target: IShareTarget;
    /** Bumped when it changed elsewhere: its access is read again. */
    version?: number;
}

const EMPTY_ACCESS: AccessValues = { entries: [], restricted: false };

/**
 * Who can see a folder or page and what they can do: its own entries
 * (those set by users editable by managers), those it inherits from its
 * folders unless restricted, and a page's owners.
 */
export function ShareDialog({
    folderNames,
    onChanged,
    onOpenChange,
    open,
    target,
    version = 0,
}: IShareDialogProps) {
    const { __, __p } = useI18N();
    const { documents: api } = useAPI();
    const { workspace } = useWorkspace();
    const { readOnly } = useWorkspaceState();
    // The server's rule for the settings: an admin by membership.
    const admin = useIsWorkspaceAdmin({ instanceAdmins: false });
    const { getLogger } = useLogger();
    const workspaceId = workspace?.id ?? '';
    // The access search's text, kept while entries are added.
    const [query, setQuery] = useState('');
    const principals = usePrincipals(open, query);

    const [access, setAccess] = useState<DocumentsAccessOutput | null>(null);
    const [loadError, setLoadError] = useState(false);
    const [round, setRound] = useState(0);

    const form = useForm<AccessValues>({
        defaultValues: EMPTY_ACCESS,
        resolver: zodResolver(accessSchema),
    });
    const { reset } = form;
    const entries = useFieldArray({ control: form.control, name: 'entries' });
    const restricted = useWatch({ control: form.control, name: 'restricted' });

    useEffect(() => {
        if (!open || !workspaceId) return;
        let cancelled = false;
        setLoadError(false);
        const read =
            target.kind === 'document'
                ? api.documentsDocumentIdAccessGet(workspaceId, target.id)
                : api.documentsFoldersFolderIdAccessGet(workspaceId, target.id);
        read.then(
            (res) => {
                if (cancelled) return;
                setAccess(res.data);
                reset({
                    entries: toAccessInput(res.data.entries),
                    restricted: res.data.restricted,
                });
            },
            (err: unknown) => {
                if (cancelled) return;
                getLogger(
                    '@busypeople/app/pages/workspace/docs/share-dialog',
                ).debug('failed to read access', {
                    id: target.id,
                    ...describeError(err),
                });
                setLoadError(true);
            },
        );
        return () => {
            cancelled = true;
        };
    }, [
        api,
        getLogger,
        open,
        reset,
        target.id,
        target.kind,
        workspaceId,
        /* effect dep */ round,
        /* effect dep */ version,
    ]);

    // A read-only workspace: who has access is shown, never changed.
    const canManage = !readOnly && hasAccess(access?.access, 'manage');
    // Guests are still revoked there, by those who manage the page.
    const managesGuests =
        target.kind === 'document' && hasAccess(access?.access, 'manage');
    // The projects and integrations folders follow them: nothing set there.
    const fixed = holdsSystemFolders(target);
    const editable = canManage && !fixed;

    const save = async (values: AccessValues) => {
        try {
            const res =
                target.kind === 'document'
                    ? await api.documentsDocumentIdAccessPut(
                          workspaceId,
                          target.id,
                          values,
                      )
                    : await api.documentsFoldersFolderIdAccessPut(
                          workspaceId,
                          target.id,
                          values,
                      );
            setAccess(res.data);
            reset({
                entries: toAccessInput(res.data.entries),
                restricted: res.data.restricted,
            });
            onChanged();
        } catch (err) {
            getLogger(
                '@busypeople/app/pages/workspace/docs/share-dialog',
            ).debug('failed to save access', {
                id: target.id,
                ...describeError(err),
            });
            const handled = setServiceErrors(form, err);
            if (!handled) {
                form.setError('root', {
                    message: __('The access could not be saved.'),
                });
            }
        }
    };

    const levels = ACCESS_LEVELS.map((value) => ({
        label: levelLabel(__p, value),
        value,
    }));
    // Entries kept by the server, shown apart: from the project.
    const kept = (access?.entries ?? []).filter((e) => !isEditableEntry(e));
    const taken = new Set([
        ...entries.fields.map(principalKey),
        ...kept.map(principalKey),
    ]);

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent
                className={cn(
                    'max-h-[90vh]',
                    'overflow-x-hidden',
                    'overflow-y-auto',
                    'sm:max-w-xl',
                )}
                data-slot="docs-share-dialog"
            >
                <DialogHeader>
                    <DialogTitle>{__('Access to %s', target.name)}</DialogTitle>
                    <DialogDescription>
                        {target.kind === 'document'
                            ? __('Who can see this page, and what they can do.')
                            : __(
                                  'Who can see this folder and what it holds, and what they can do.',
                              )}
                    </DialogDescription>
                </DialogHeader>

                {loadError ? (
                    <Alert variant="destructive">
                        <AlertDescription>
                            {__('The access could not be loaded.')}
                        </AlertDescription>
                    </Alert>
                ) : !access ? (
                    <div className={cn('flex', 'flex-col', 'gap-2')}>
                        <Skeleton className={cn('h-8', 'w-full')} />
                        <Skeleton className={cn('h-8', 'w-full')} />
                    </div>
                ) : (
                    <Form
                        className={cn('flex', 'flex-col', 'gap-5')}
                        form={form}
                        onSubmit={save}
                    >
                        <p className={cn('text-muted-foreground', 'text-sm')}>
                            {__(
                                'Your access: %s',
                                levelLabel(__p, access.access),
                            )}
                        </p>
                        <FormRootError />

                        {fixed && (
                            <p
                                className={cn(
                                    'text-muted-foreground',
                                    'text-sm',
                                )}
                            >
                                {target.system === 'integrations'
                                    ? __(
                                          'Only the workspace admins see this folder; each integration’s folder has its own access.',
                                      )
                                    : __(
                                          'Anyone in at least one project sees this folder; each project folder has its own access.',
                                      )}
                            </p>
                        )}

                        {target.parented && !fixed && (
                            <FormSwitch
                                control={form.control}
                                controlDisabled={!editable || !!target.system}
                                description={
                                    target.system === 'project'
                                        ? __(
                                              "A project's folder always has its own access.",
                                          )
                                        : target.system === 'integration'
                                          ? __(
                                                'An integration’s folder always has its own access.',
                                            )
                                          : __(
                                                "Only the people listed here have access, not those of the folder it's in.",
                                            )
                                }
                                label={__('Restricted')}
                                name="restricted"
                            />
                        )}

                        <section
                            className={cn('flex', 'flex-col', 'gap-2')}
                            data-slot="docs-share-entries"
                        >
                            <h3 className={cn('font-medium', 'text-sm')}>
                                {__('People with access')}
                            </h3>
                            {kept.map((entry) => (
                                <EntryRow
                                    entry={entry}
                                    key={entry.id}
                                    principals={principals}
                                    source={
                                        entry.source === 'system'
                                            ? target.system === 'integration'
                                                ? __p(
                                                      'share-source',
                                                      'Integration',
                                                  )
                                                : __p('share-source', 'Project')
                                            : __p(
                                                  'share-source',
                                                  'Project link',
                                              )
                                    }
                                >
                                    {levelLabel(__p, entry.level)}
                                </EntryRow>
                            ))}
                            {entries.fields.map((field, index) => (
                                <EntryRow
                                    entry={field}
                                    key={field.id}
                                    principals={principals}
                                >
                                    {editable ? (
                                        <div
                                            className={cn(
                                                'flex',
                                                'gap-1',
                                                'items-center',
                                            )}
                                        >
                                            <FormSelect
                                                control={form.control}
                                                controlClassName={cn(
                                                    'h-8',
                                                    'w-36',
                                                )}
                                                label={__('Access')}
                                                labelClassName={cn('sr-only')}
                                                name={`entries.${index}.level`}
                                                options={levels}
                                            />
                                            <Button
                                                aria-label={__('Remove access')}
                                                size="icon"
                                                type="button"
                                                variant="ghost"
                                                onClick={() =>
                                                    entries.remove(index)
                                                }
                                            >
                                                <X className={cn('size-4')} />
                                            </Button>
                                        </div>
                                    ) : (
                                        levelLabel(__p, field.level)
                                    )}
                                </EntryRow>
                            ))}
                            {!kept.length && !entries.fields.length && (
                                <p
                                    className={cn(
                                        'text-muted-foreground',
                                        'text-sm',
                                    )}
                                >
                                    {__('No one is given access here.')}
                                </p>
                            )}
                            {editable &&
                                entries.fields.length + kept.length <
                                    MAX_ACCESS_ENTRIES && (
                                    <AddEntry
                                        principals={principals}
                                        query={query}
                                        taken={taken}
                                        onAdd={(entry) => entries.append(entry)}
                                        onQueryChange={setQuery}
                                    />
                                )}
                        </section>

                        {!restricted && access.inherited.length > 0 && (
                            <section
                                className={cn('flex', 'flex-col', 'gap-2')}
                                data-slot="docs-share-inherited"
                            >
                                <h3 className={cn('font-medium', 'text-sm')}>
                                    {__('Inherited')}
                                </h3>
                                {access.inherited.map((entry) => (
                                    <EntryRow
                                        entry={entry}
                                        key={entry.id}
                                        principals={principals}
                                        source={__(
                                            'From %s',
                                            (entry.folder &&
                                                folderNames.get(
                                                    entry.folder,
                                                )) ||
                                                __('a parent folder'),
                                        )}
                                    >
                                        {levelLabel(__p, entry.level)}
                                    </EntryRow>
                                ))}
                            </section>
                        )}

                        {editable && form.formState.isDirty && (
                            <DialogFooter>
                                <Button
                                    type="button"
                                    variant="ghost"
                                    onClick={() => form.reset()}
                                >
                                    {__('Cancel')}
                                </Button>
                                <FormSubmit>{__('Save access')}</FormSubmit>
                            </DialogFooter>
                        )}
                    </Form>
                )}

                {target.kind === 'document' && target.owners && access && (
                    <Owners
                        canManage={canManage}
                        documentId={target.id}
                        owners={target.owners}
                        onChanged={() => {
                            onChanged();
                            setRound((r) => r + 1);
                        }}
                    />
                )}

                {managesGuests && (
                    <PageGuests
                        admin={admin}
                        className={cn('border-t', 'pt-4')}
                        documentId={target.id}
                        readOnly={readOnly}
                        settingsLink={<GuestsSettingLink />}
                    />
                )}
            </DialogContent>
        </Dialog>
    );
}

type Translate = ReturnType<typeof useI18N>['__p'];

/** What a level lets one do, as a label. */
function levelLabel(__p: Translate, level: string): string {
    switch (level) {
        case 'comment':
            return __p('share-level', 'Can comment');
        case 'edit':
            return __p('share-level', 'Can edit');
        case 'manage':
            return __p('share-level', 'Can manage');
        default:
            return __p('share-level', 'Can view');
    }
}

/** One entry: who, where it comes from, then its level (or its controls). */
function EntryRow({
    children,
    entry,
    principals,
    source,
}: {
    children: React.ReactNode;
    entry: Pick<IAccessEntry, 'principal' | 'principal_id'>;
    principals: IPrincipals;
    source?: string;
}) {
    return (
        <div
            className={cn(
                'flex',
                'gap-3',
                'items-center',
                'justify-between',
                'min-h-9',
            )}
            data-slot="docs-share-entry"
        >
            <div className={cn('flex', 'gap-2', 'items-center', 'min-w-0')}>
                <PrincipalName entry={entry} principals={principals} />
                {source && (
                    <Badge className={cn('shrink-0')} variant="outline">
                        {source}
                    </Badge>
                )}
            </div>
            <div className={cn('shrink-0', 'text-muted-foreground', 'text-sm')}>
                {children}
            </div>
        </div>
    );
}

/** Who an entry gives access to. */
function PrincipalName({
    entry,
    principals,
}: {
    entry: Pick<IAccessEntry, 'principal' | 'principal_id'>;
    principals: IPrincipals;
}) {
    const { __ } = useI18N();
    const { workspaces } = useAPI();
    const { workspace } = useWorkspace();
    const id = entry.principal_id;
    const name = id ? principals.names.get(id) : undefined;
    const text = (() => {
        switch (entry.principal) {
            case 'chat_participants':
                return __('Participants of %s', name ?? __('a chat'));
            case 'group':
                return name ?? __('A group');
            case 'project_admins':
                return __('Admins of %s', name ?? __('a project'));
            case 'project_members':
                return __('Members of %s', name ?? __('a project'));
            case 'workspace_admins':
                return __('Workspace admins');
            case 'workspace_members':
                return __('Everyone in the workspace');
            default:
                return null;
        }
    })();
    if (entry.principal === 'user' && id && workspace) {
        return (
            <User
                api={workspaces}
                className={cn('text-sm', 'truncate')}
                id={id}
                workspaceId={workspace.id}
            />
        );
    }
    return <span className={cn('text-sm', 'truncate')}>{text ?? id}</span>;
}

/** One match of the access search. */
interface ICandidate {
    detail?: string;
    entry: { principal: AccessPrincipal; principal_id?: string };
    icon: LucideIcon;
    key: string;
    label: string;
}

/**
 * Gives someone access, at the level chosen: one search over members,
 * groups, projects (their members or admins), chats and the workspace.
 */
function AddEntry({
    onAdd,
    onQueryChange,
    principals,
    query,
    taken,
}: {
    onAdd: (entry: AccessValues['entries'][number]) => void;
    onQueryChange: (query: string) => void;
    principals: IPrincipals;
    query: string;
    taken: ReadonlySet<string>;
}) {
    const { __, __n, __p } = useI18N();
    const nameOf = useMemberDisplayName();
    // Without the names the workspace doesn't use.
    const shown = useShownMember();
    const form = useForm<LevelValues>({
        defaultValues: { level: 'view' },
        resolver: zodResolver(levelSchema),
    });
    const results = principals.results;
    const typed = query.trim().toLowerCase();
    const matches = (label: string) =>
        !typed || label.toLowerCase().includes(typed);

    const candidates: ICandidate[] = [];
    const everyone = __('Everyone in the workspace');
    if (matches(everyone)) {
        candidates.push({
            detail: results
                ? __n(
                      '%s member',
                      '%s members',
                      results.workspace_members_count,
                      results.workspace_members_count,
                  )
                : undefined,
            entry: { principal: 'workspace_members' },
            icon: Building2,
            key: 'workspace_members',
            label: everyone,
        });
    }
    const admins = __('Workspace admins');
    if (matches(admins)) {
        candidates.push({
            entry: { principal: 'workspace_admins' },
            icon: ShieldCheck,
            key: 'workspace_admins',
            label: admins,
        });
    }
    if (results && typed) {
        for (const m of results.members.map(shown)) {
            candidates.push({
                entry: { principal: 'user', principal_id: m.user_id },
                icon: UserRound,
                key: `user:${m.user_id}`,
                label: nameOf(m),
            });
        }
    }
    for (const g of results?.groups ?? []) {
        candidates.push({
            detail: __n(
                '%s member',
                '%s members',
                g.members_count,
                g.members_count,
            ),
            entry: { principal: 'group', principal_id: g.id },
            icon: UsersRound,
            key: `group:${g.id}`,
            label: g.name,
        });
    }
    for (const p of results?.projects ?? []) {
        candidates.push(
            {
                detail: __n(
                    '%s member',
                    '%s members',
                    p.members_count,
                    p.members_count,
                ),
                entry: { principal: 'project_members', principal_id: p.id },
                icon: Folder,
                key: `project_members:${p.id}`,
                label: __('Members of %s', p.name),
            },
            {
                detail: __n(
                    '%s admin',
                    '%s admins',
                    p.admins_count,
                    p.admins_count,
                ),
                entry: { principal: 'project_admins', principal_id: p.id },
                icon: Folder,
                key: `project_admins:${p.id}`,
                label: __('Admins of %s', p.name),
            },
        );
    }
    for (const c of results?.chats ?? []) {
        if (!c.name) continue;
        candidates.push({
            detail: __n(
                '%s member',
                '%s members',
                c.members_count,
                c.members_count,
            ),
            entry: { principal: 'chat_participants', principal_id: c.id },
            icon: MessageSquare,
            key: `chat_participants:${c.id}`,
            label: __('Participants of %s', c.name),
        });
    }
    const offered = candidates.filter((c) => !taken.has(principalKey(c.entry)));

    const pick = (candidate: ICandidate) => {
        onAdd({ ...candidate.entry, level: form.getValues('level') });
        onQueryChange('');
    };

    return (
        <div
            className={cn(
                'border',
                'border-dashed',
                'flex',
                'flex-col',
                'gap-3',
                'p-3',
                'rounded-md',
            )}
            data-slot="docs-share-add"
        >
            <label
                className={cn('font-medium', 'text-sm')}
                htmlFor="docs-share-search"
            >
                {__('Give access to')}
            </label>
            {/* Side by side, stacked on small screens. */}
            <div
                className={cn(
                    'flex',
                    'flex-col',
                    'gap-2',
                    'sm:flex-row',
                    'sm:items-center',
                )}
            >
                <Input
                    autoComplete="off"
                    className={cn('flex-1', 'min-w-0')}
                    id="docs-share-search"
                    placeholder={__(
                        'Search members, groups, projects or chats…',
                    )}
                    value={query}
                    onChange={(e) => onQueryChange(e.target.value)}
                />
                <div className={cn('shrink-0', 'sm:w-40', 'w-full')}>
                    <FormSelect
                        control={form.control}
                        controlClassName={cn('w-full')}
                        label={__('Access')}
                        labelClassName={cn('sr-only')}
                        name="level"
                        options={ACCESS_LEVELS.map((value) => ({
                            label: levelLabel(__p, value),
                            value,
                        }))}
                    />
                </div>
            </div>
            <ul
                aria-label={__('Matches')}
                className={cn(
                    'flex',
                    'flex-col',
                    'max-h-56',
                    'overflow-y-auto',
                )}
                data-slot="docs-share-matches"
            >
                {offered.map((c) => {
                    const Icon = c.icon;
                    return (
                        <li key={c.key}>
                            <button
                                className={cn(
                                    'flex',
                                    'gap-2',
                                    'hover:bg-accent',
                                    'items-center',
                                    'px-2',
                                    'py-1.5',
                                    'rounded-sm',
                                    'text-left',
                                    'text-sm',
                                    'w-full',
                                )}
                                type="button"
                                onClick={() => pick(c)}
                            >
                                <Icon
                                    className={cn(
                                        'shrink-0',
                                        'size-4',
                                        'text-muted-foreground',
                                    )}
                                />
                                <span className={cn('flex-1', 'truncate')}>
                                    {c.label}
                                </span>
                                {c.detail && (
                                    <span
                                        className={cn(
                                            'shrink-0',
                                            'text-muted-foreground',
                                            'text-xs',
                                        )}
                                    >
                                        {c.detail}
                                    </span>
                                )}
                                <Plus className={cn('shrink-0', 'size-4')} />
                            </button>
                        </li>
                    );
                })}
                {!offered.length && (
                    <li
                        className={cn(
                            'px-2',
                            'py-1.5',
                            'text-muted-foreground',
                            'text-sm',
                        )}
                    >
                        {__('No match.')}
                    </li>
                )}
            </ul>
        </div>
    );
}

/**
 * A page's owners, who always manage it: added and removed at once by
 * managers, one always kept.
 */
function Owners({
    canManage,
    documentId,
    onChanged,
    owners,
}: {
    canManage: boolean;
    documentId: string;
    onChanged: () => void;
    owners: string[];
}) {
    const { __ } = useI18N();
    const { documents: api, workspaces } = useAPI();
    const { workspace } = useWorkspace();
    const { getLogger } = useLogger();
    const [error, setError] = useState<null | string>(null);
    const workspaceId = workspace?.id ?? '';

    const change = async (userId: string, add: boolean) => {
        setError(null);
        try {
            if (add) {
                await api.documentsDocumentIdOwnersUserIdPut(
                    workspaceId,
                    documentId,
                    userId,
                );
            } else {
                await api.documentsDocumentIdOwnersUserIdDelete(
                    workspaceId,
                    documentId,
                    userId,
                );
            }
            onChanged();
        } catch (err) {
            getLogger(
                '@busypeople/app/pages/workspace/docs/share-dialog',
            ).debug('failed to change owners', {
                documentId,
                ...describeError(err),
            });
            setError(
                getServiceError(err)?.message ??
                    (add
                        ? __('The owner could not be added.')
                        : __('The owner could not be removed.')),
            );
        }
    };

    return (
        <section
            className={cn('border-t', 'flex', 'flex-col', 'gap-2', 'pt-4')}
            data-slot="docs-share-owners"
        >
            <h3 className={cn('font-medium', 'text-sm')}>{__('Owners')}</h3>
            <p className={cn('text-muted-foreground', 'text-xs')}>
                {__('Owners can always manage the page.')}
            </p>
            {error && (
                <Alert variant="destructive">
                    <AlertDescription>{error}</AlertDescription>
                </Alert>
            )}
            {owners.map((id) => (
                <div
                    className={cn('flex', 'items-center', 'justify-between')}
                    key={id}
                >
                    <User
                        api={workspaces}
                        className={cn('text-sm', 'truncate')}
                        id={id}
                        workspaceId={workspaceId}
                    />
                    {canManage && owners.length > 1 && (
                        <Button
                            aria-label={__('Remove owner')}
                            size="icon"
                            variant="ghost"
                            onClick={() => change(id, false)}
                        >
                            <X className={cn('size-4')} />
                        </Button>
                    )}
                </div>
            ))}
            {canManage && (
                <WorkspaceUserPicker
                    exclude={owners}
                    kind="person"
                    placeholder={__('Add an owner…')}
                    onPicked={(member) => change(member.user_id, true)}
                />
            )}
        </section>
    );
}
