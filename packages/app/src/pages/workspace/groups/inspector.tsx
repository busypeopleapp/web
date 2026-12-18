import { useState } from 'react';
import { useForm } from 'react-hook-form';

import { StartHereEditor } from '@busypeople/app/pages/workspace/docs/start-here-editor';
import {
    emptyGroup,
    groupSchema,
    groupValues,
    type GroupValues,
    toGroupPatchInput,
    toGroupPostInput,
} from '@busypeople/app/pages/workspace/groups/schema';
import { describeError } from '@busypeople/lib/error/describe';
import { getServiceError } from '@busypeople/lib/error/service.error';
import { setServiceErrors } from '@busypeople/lib/form/set-service-errors';
import type { WorkspacesGroupOutput } from '@busypeople/server/client/api';
import { Alert, AlertDescription } from '@busypeople/ui/components/alert';
import { Button } from '@busypeople/ui/components/button';
import {
    Form,
    FormInput,
    FormRootError,
    FormSubmit,
    FormTextarea,
} from '@busypeople/ui/components/form';
import { Highlight } from '@busypeople/ui/components/highlight';
import { ReadOnlyNote } from '@busypeople/ui/components/read-only-note';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import { WorkspaceUserPicker } from '@busypeople/ui/components/workspace-user-picker';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQueryPaginated from '@busypeople/ui/hooks/api/use-query-paginated';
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
import { Trash2, X } from 'lucide-react';

const MEMBERS_PAGE = 50;

type Group = WorkspacesGroupOutput;

interface IGroupInspectorProps {
    /** The group; none to create one. */
    group: Group | null;
    /** What the list was searched for: marked here too. */
    highlight?: string;
    /** Deleted: gone from the list. */
    onDeleted: () => void;
    /** Created or changed: the group as the server returned it. */
    onSaved: (group: Group) => void;
}

/**
 * A group of members, for workspace admins: its name and description, the
 * members in it (added through the member search, removed one by one), and
 * its deletion. Creating one asks for its name first.
 */
export function GroupInspector({
    group,
    highlight = '',
    onDeleted,
    onSaved,
}: IGroupInspectorProps) {
    const { __, __n, locale } = useI18N();
    const nameOf = useMemberDisplayName();
    const { workspaces: api } = useAPI();
    const { workspace } = useWorkspace();
    // A read-only workspace: the group shown, nothing changed.
    const { readOnly } = useWorkspaceState();
    const { getLogger } = useLogger();
    // Without the names the workspace doesn't use.
    const shown = useShownMember();
    const workspaceId = workspace?.id ?? '';
    const [membersRound, setMembersRound] = useState(0);
    const [memberError, setMemberError] = useState<null | string>(null);
    const [deleting, setDeleting] = useState(false);
    const [deleteError, setDeleteError] = useState<null | string>(null);
    const log = (what: string, err: unknown) =>
        getLogger('@busypeople/app/pages/workspace/groups/inspector').debug(
            what,
            { group: group?.id, ...describeError(err) },
        );

    const form = useForm<GroupValues>({
        defaultValues: group ? groupValues(group) : emptyGroup,
        resolver: zodResolver(groupSchema),
    });

    const save = async (values: GroupValues) => {
        try {
            if (group) {
                const changes = toGroupPatchInput(group, values);
                if (Object.keys(changes).length === 0) return;
                const res = await api.workspacesGroupsGroupIdPatch(
                    workspaceId,
                    group.id,
                    changes,
                );
                form.reset(groupValues(res.data));
                onSaved(res.data);
            } else {
                const res = await api.workspacesGroupsPost(
                    workspaceId,
                    toGroupPostInput(values),
                );
                onSaved(res.data);
            }
        } catch (err) {
            log('failed to save a group', err);
            const handled = setServiceErrors(form, err, {
                conflict: {
                    field: 'name',
                    message: __('A group with this name already exists.'),
                },
            });
            if (!handled) {
                form.setError('root', {
                    message: __('The group could not be saved.'),
                });
            }
        }
    };

    const members = useAPIQueryPaginated(
        (range) =>
            group
                ? api.workspacesGroupsGroupIdMembersGet(
                      workspaceId,
                      group.id,
                      range,
                  )
                : Promise.resolve({ data: { list: [] }, status: 200 }),
        MEMBERS_PAGE,
        [api, group?.id, membersRound, workspaceId],
        '@busypeople/app/pages/workspace/groups/inspector:members',
    );

    // The group's count changes with its members: read it again.
    const reloadGroup = () => {
        if (!group) return;
        setMembersRound((r) => r + 1);
        api.workspacesGroupsGroupIdGet(workspaceId, group.id)
            .then((res) => onSaved(res.data))
            .catch((err: unknown) => log('failed to reload a group', err));
    };

    const addMember = async (userId: string) => {
        if (!group) return;
        setMemberError(null);
        try {
            const res = await api.workspacesGroupsGroupIdMembersPost(
                workspaceId,
                group.id,
                { users: [userId] },
            );
            onSaved(res.data);
            setMembersRound((r) => r + 1);
        } catch (err) {
            log('failed to add a member to a group', err);
            setMemberError(
                getServiceError(err)?.message ??
                    __('The member could not be added.'),
            );
        }
    };

    const removeMember = async (userId: string) => {
        if (!group) return;
        setMemberError(null);
        try {
            await api.workspacesGroupsGroupIdMembersUserIdDelete(
                workspaceId,
                group.id,
                userId,
            );
            reloadGroup();
        } catch (err) {
            log('failed to remove a member from a group', err);
            setMemberError(__('The member could not be removed.'));
        }
    };

    const remove = async () => {
        if (!group) return;
        setDeleting(true);
        setDeleteError(null);
        try {
            await api.workspacesGroupsGroupIdDelete(workspaceId, group.id);
            onDeleted();
        } catch (err) {
            log('failed to delete a group', err);
            setDeleteError(__('The group could not be deleted.'));
            setDeleting(false);
        }
    };

    const section = cn('border-t', 'flex', 'flex-col', 'gap-3', 'pt-5');
    const heading = cn('font-medium', 'text-sm');
    const hint = cn('text-muted-foreground', 'text-xs');

    return (
        <div
            className={cn('flex', 'flex-col', 'gap-5', 'p-5')}
            data-slot="group-inspector"
        >
            <div className={cn('flex', 'flex-col', 'gap-1')}>
                <h2
                    className={cn('font-semibold', 'text-lg', 'tracking-tight')}
                >
                    {group ? (
                        <Highlight query={highlight} text={group.name} />
                    ) : (
                        __('New group')
                    )}
                </h2>
                <p className={hint}>
                    {__(
                        'Groups give access to documents to several members at once, and can be mentioned.',
                    )}
                </p>
            </div>

            <Form
                className={cn('flex', 'flex-col', 'gap-4')}
                form={form}
                onSubmit={save}
            >
                <FormRootError />
                <FormInput
                    autoComplete="off"
                    control={form.control}
                    controlDisabled={readOnly}
                    label={__('Name')}
                    name="name"
                    required
                />
                <FormTextarea
                    control={form.control}
                    controlDisabled={readOnly}
                    description={__('What the group is for. Optional.')}
                    label={__('Description')}
                    name="description"
                    rows={3}
                />
                {readOnly && (
                    <ReadOnlyNote className={cn('justify-start', 'px-0')} />
                )}
                {!readOnly && (!group || form.formState.isDirty) && (
                    <div className={cn('flex', 'gap-2')}>
                        <FormSubmit>
                            {group ? __('Save') : __('Create group')}
                        </FormSubmit>
                        {group && (
                            <Button
                                type="button"
                                variant="ghost"
                                onClick={() => form.reset()}
                            >
                                {__('Cancel')}
                            </Button>
                        )}
                    </div>
                )}
            </Form>

            {group && (
                <div className={section} data-slot="group-members">
                    <h3 className={heading}>
                        {__n(
                            '%s member',
                            '%s members',
                            group.members_count,
                            group.members_count.toLocaleString(
                                locale.luxonCode,
                            ),
                        )}
                    </h3>
                    {!readOnly && (
                        <WorkspaceUserPicker
                            kind="person"
                            notIn={{ group: group.id }}
                            placeholder={__('Add a member…')}
                            onPicked={(m) => void addMember(m.user_id)}
                        />
                    )}
                    {memberError && (
                        <Alert variant="destructive">
                            <AlertDescription>{memberError}</AlertDescription>
                        </Alert>
                    )}
                    <ul className={cn('flex', 'flex-col')}>
                        {members.items.map(shown).map((m) => (
                            <li
                                className={cn(
                                    'flex',
                                    'gap-2',
                                    'items-center',
                                    'py-1.5',
                                )}
                                data-slot="group-member"
                                key={m.user_id}
                            >
                                <span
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
                                            'text-sm',
                                            'truncate',
                                        )}
                                    >
                                        {nameOf(m)}
                                    </span>
                                    {/* Without a name, the email is the label. */}
                                    {nameOf(m) !== m.email && (
                                        <span className={cn(hint, 'truncate')}>
                                            {m.email}
                                        </span>
                                    )}
                                </span>
                                {!readOnly && (
                                    <Button
                                        aria-label={__(
                                            'Remove %s from the group',
                                            nameOf(m),
                                        )}
                                        size="icon-sm"
                                        title={__(
                                            'Remove %s from the group',
                                            nameOf(m),
                                        )}
                                        type="button"
                                        variant="ghost"
                                        onClick={() =>
                                            void removeMember(m.user_id)
                                        }
                                    >
                                        <X className={cn('size-4')} />
                                    </Button>
                                )}
                            </li>
                        ))}
                        {members.loading &&
                            Array.from({ length: 3 }, (_, i) => (
                                <li className={cn('py-1.5')} key={`s${i}`}>
                                    <Skeleton className={cn('h-8')} />
                                </li>
                            ))}
                        {!members.loading && members.items.length === 0 && (
                            <li className={hint}>
                                {__('No members yet: add some above.')}
                            </li>
                        )}
                        {!members.done && (
                            <li
                                className={cn('h-1')}
                                ref={members.sentinelRef}
                            />
                        )}
                    </ul>
                </div>
            )}

            {group && (
                <div className={section} data-slot="group-start-here">
                    <h3 className={heading}>{__('Pages to read first')}</h3>
                    <p className={hint}>
                        {__(
                            'Newcomers in this group read these on their Home, after the workspace’s, in this order.',
                        )}
                    </p>
                    <StartHereEditor
                        list={{
                            list: () =>
                                api.workspacesGroupsGroupIdStartHereGet(
                                    workspaceId,
                                    group.id,
                                    true,
                                ),
                            order: (ids) =>
                                api.workspacesGroupsGroupIdStartHereOrderPut(
                                    workspaceId,
                                    group.id,
                                    { ids },
                                ),
                            pin: (id) =>
                                api.workspacesGroupsGroupIdStartHereDocumentIdPut(
                                    workspaceId,
                                    group.id,
                                    id,
                                ),
                            unpin: (id) =>
                                api.workspacesGroupsGroupIdStartHereDocumentIdDelete(
                                    workspaceId,
                                    group.id,
                                    id,
                                ),
                        }}
                        listKey={group.id}
                    />
                </div>
            )}

            {group && !readOnly && (
                <div className={section} data-slot="group-delete">
                    <Button
                        className={cn('w-fit')}
                        confirmOnClick={{
                            message: __(
                                'The access %s gave to documents is no longer given. Its members stay in the workspace.',
                                group.name,
                            ),
                            title: __('Delete %s?', group.name),
                        }}
                        disabled={deleting}
                        size="sm"
                        type="button"
                        variant="destructive"
                        onClick={() => void remove()}
                    >
                        <Trash2 className={cn('size-4')} />
                        {__('Delete group')}
                    </Button>
                    {deleteError && (
                        <Alert variant="destructive">
                            <AlertDescription>{deleteError}</AlertDescription>
                        </Alert>
                    )}
                </div>
            )}
        </div>
    );
}
