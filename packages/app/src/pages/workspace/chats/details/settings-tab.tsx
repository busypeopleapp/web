import * as React from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate } from 'react-router';

import {
    settingsSchema,
    type SettingsValues,
    toSettingsPatch,
    toSettingsValues,
} from '@busypeople/app/pages/workspace/chats/schema';
import type { IChatPermissions } from '@busypeople/lib/chats/permissions';
import { describeError } from '@busypeople/lib/error/describe';
import { getServiceError } from '@busypeople/lib/error/service.error';
import { setServiceErrors } from '@busypeople/lib/form/set-service-errors';
import type { ChatsChatOutput as Chat } from '@busypeople/server/client/api';
import { Alert, AlertDescription } from '@busypeople/ui/components/alert';
import { Button } from '@busypeople/ui/components/button';
import {
    Form,
    FormInput,
    FormRootError,
    FormSelect,
    FormSubmit,
    FormSwitch,
    FormTextarea,
} from '@busypeople/ui/components/form';
import { Separator } from '@busypeople/ui/components/separator';
import useAPI from '@busypeople/ui/hooks/api/use';
import useChats from '@busypeople/ui/hooks/chats/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

import { zodResolver } from '@hookform/resolvers/zod';
import { Archive, ArchiveRestore, LogOut, Trash2 } from 'lucide-react';

interface ISettingsTabProps {
    can: IChatPermissions;
    chat: Chat;
    onChange: (chat: Chat) => void;
}

/** The chat's name and description, and its channel options. */
function SettingsForm({ can, chat, onChange }: ISettingsTabProps) {
    const { __, __p } = useI18N();
    const { chats: api } = useAPI();
    const { workspace } = useWorkspace();
    const { getLogger } = useLogger();
    const kind = chat.kind === 'channel' ? 'channel' : 'group';
    const schema = React.useMemo(() => settingsSchema(kind), [kind]);
    const initial = React.useMemo(() => toSettingsValues(chat), [chat]);
    const form = useForm<SettingsValues>({
        defaultValues: initial,
        resolver: zodResolver(schema),
    });

    React.useEffect(() => {
        form.reset(initial);
    }, [form, initial]);

    const onSubmit = async (values: SettingsValues) => {
        const patch = toSettingsPatch(initial, values);
        if (!patch || !workspace) return;
        try {
            const res = await api.chatsIdPatch(workspace.id, chat.id, patch);
            onChange(res.data as Chat);
        } catch (err) {
            getLogger(
                '@busypeople/app/pages/workspace/chats/details:settings',
            ).debug('failed to save chat settings', describeError(err));
            if (
                !setServiceErrors(form, err, {
                    conflict: {
                        field: 'name',
                        message: __('A channel with this name already exists.'),
                    },
                })
            ) {
                form.setError('root', {
                    message: __('Failed to save the settings.'),
                });
            }
        }
    };

    const channelOptions =
        chat.kind === 'channel' &&
        can.settings &&
        chat.visibility !== 'private';

    return (
        <Form
            className={cn('flex', 'flex-col', 'gap-4')}
            form={form}
            onSubmit={onSubmit}
        >
            <FormRootError />
            <FormInput
                control={form.control}
                label={__('Name')}
                name="name"
                required={kind === 'channel'}
            />
            <FormTextarea
                control={form.control}
                label={__('Description')}
                name="description"
            />
            {channelOptions && (
                <>
                    <FormSelect
                        control={form.control}
                        label={__('Visibility')}
                        name="visibility"
                        options={[
                            {
                                label: __p(
                                    'chat-visibility',
                                    'Public: anyone can find and join it',
                                ),
                                value: 'public',
                            },
                            {
                                label: __p(
                                    'chat-visibility',
                                    'Closed: by invitation only',
                                ),
                                value: 'closed',
                            },
                        ]}
                    />
                    <FormSwitch
                        control={form.control}
                        label={__('Members can invite people')}
                        name="members_can_invite"
                    />
                </>
            )}
            <div className={cn('flex', 'justify-end')}>
                <FormSubmit>{__('Save')}</FormSubmit>
            </div>
        </Form>
    );
}

/**
 * What the user may change in a chat: its settings, archive it, delete it,
 * leave it.
 */
export function SettingsTab({ can, chat, onChange }: ISettingsTabProps) {
    const { __ } = useI18N();
    const { chats: api } = useAPI();
    const { remove } = useChats();
    const { workspace } = useWorkspace();
    const { getLogger } = useLogger();
    const navigate = useNavigate();
    const [error, setError] = React.useState<string | null>(null);
    const workspaceId = workspace?.id ?? '';
    const archived = chat.state === 'archived';

    const fail = (what: string, err: unknown, message: string) => {
        getLogger(
            '@busypeople/app/pages/workspace/chats/details:settings',
        ).debug(`failed to ${what}`, { chat: chat.id, ...describeError(err) });
        setError(message);
    };

    const setArchived = (next: boolean) => {
        setError(null);
        api.chatsIdPatch(workspaceId, chat.id, { archived: next })
            .then((res) => onChange(res.data as Chat))
            .catch((err: unknown) =>
                fail(
                    'archive',
                    err,
                    getServiceError(err)?.message ??
                        __('The change could not be saved.'),
                ),
            );
    };

    // Gone from the list: back to the chats.
    const leaveChat = () => {
        remove(chat.id);
        navigate('/chats');
    };

    const deleteChat = () => {
        setError(null);
        api.chatsIdDelete(workspaceId, chat.id)
            .then(leaveChat)
            .catch((err: unknown) =>
                fail(
                    'delete',
                    err,
                    getServiceError(err)?.message ??
                        __('Failed to delete the chat.'),
                ),
            );
    };

    const leave = () => {
        setError(null);
        api.chatsIdLeavePost(workspaceId, chat.id)
            .then(leaveChat)
            .catch((err: unknown) => {
                const status = (err as { response?: { status?: number } })
                    .response?.status;
                fail(
                    'leave',
                    err,
                    status === 409
                        ? __(
                              'You are its last admin: make someone else admin before leaving.',
                          )
                        : (getServiceError(err)?.message ??
                              __('Failed to leave the chat.')),
                );
            });
    };

    const actions = can.archive || can.delete || can.leave;
    return (
        <div className={cn('flex', 'flex-col', 'gap-4')}>
            {can.recorded && (can.rename || can.archive || can.delete) && (
                <Alert variant="warning">
                    <AlertDescription>
                        {__(
                            'Your changes here are recorded in the workspace admin log.',
                        )}
                    </AlertDescription>
                </Alert>
            )}
            {error && (
                <Alert variant="destructive">
                    <AlertDescription>{error}</AlertDescription>
                </Alert>
            )}
            {(can.rename || can.settings) && (
                <SettingsForm can={can} chat={chat} onChange={onChange} />
            )}
            {(can.rename || can.settings) && actions && <Separator />}
            {actions && (
                <div className={cn('flex', 'flex-wrap', 'gap-2')}>
                    {can.archive && (
                        <Button
                            variant="outline"
                            onClick={() => setArchived(!archived)}
                        >
                            {archived ? <ArchiveRestore /> : <Archive />}
                            {archived ? __('Unarchive') : __('Archive')}
                        </Button>
                    )}
                    {can.leave && (
                        <Button
                            confirmOnClick={{
                                message: __(
                                    'You will no longer receive its messages.',
                                ),
                                title: __('Leave this chat?'),
                            }}
                            variant="outline"
                            onClick={leave}
                        >
                            <LogOut />
                            {__('Leave')}
                        </Button>
                    )}
                    {can.delete && (
                        <Button
                            confirmOnClick={{
                                message: __(
                                    'Its messages are deleted for everyone. This cannot be undone.',
                                ),
                                title: __('Delete this chat?'),
                            }}
                            variant="destructive"
                            onClick={deleteChat}
                        >
                            <Trash2 />
                            {__('Delete')}
                        </Button>
                    )}
                </div>
            )}
        </div>
    );
}
