import * as React from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { useNavigate } from 'react-router';

import { MemberPicks } from '@busypeople/app/pages/workspace/chats/member-picks';
import {
    privateFailure,
    usePrivateAccess,
    usePrivateMessage,
} from '@busypeople/app/pages/workspace/chats/private-access';
import { PrivateAccessNotice } from '@busypeople/app/pages/workspace/chats/private-access-notice';
import {
    channelDefaults,
    channelSchema,
    type ChannelValues,
    groupDefaults,
    groupSchema,
    type GroupValues,
    toChannelInput,
    toGroupInput,
} from '@busypeople/app/pages/workspace/chats/schema';
import { useOpenDirect } from '@busypeople/app/pages/workspace/chats/use-open-direct';
import { describeError } from '@busypeople/lib/error/describe';
import { getServiceError } from '@busypeople/lib/error/service.error';
import { setServiceErrors } from '@busypeople/lib/form/set-service-errors';
import type { ChatsChatOutput as Chat } from '@busypeople/server/client/api';
import { Button } from '@busypeople/ui/components/button';
import {
    Dialog,
    DialogClose,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@busypeople/ui/components/dialog';
import {
    Form,
    FormField,
    FormInput,
    FormRootError,
    FormSelect,
    FormSubmit,
    FormSwitch,
    FormTextarea,
} from '@busypeople/ui/components/form';
import { WorkspaceUserPicker } from '@busypeople/ui/components/workspace-user-picker';
import useAPI from '@busypeople/ui/hooks/api/use';
import useChats from '@busypeople/ui/hooks/chats/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useWorkspaceSettings from '@busypeople/ui/hooks/workspace-settings/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

import { zodResolver } from '@hookform/resolvers/zod';

interface IDialogProps {
    onOpenChange: (open: boolean) => void;
    open: boolean;
}

/** Adds a new chat to the list, opens it and closes the dialog. */
function useOpenCreated(onOpenChange: (open: boolean) => void) {
    const { upsert } = useChats();
    const navigate = useNavigate();
    return (chat: Chat) => {
        upsert(chat);
        onOpenChange(false);
        navigate(`/chats/${chat.id}`);
    };
}

/** Creates a channel (workspace admins): name, description, visibility. */
export function NewChannelDialog({ onOpenChange, open }: IDialogProps) {
    const { __, __p } = useI18N();
    const privateAvailable = usePrivateAccess() === 'ready';
    const privateMessage = usePrivateMessage();
    const { chats: api } = useAPI();
    const { workspace } = useWorkspace();
    const { getLogger } = useLogger();
    const opened = useOpenCreated(onOpenChange);
    const schema = React.useMemo(
        () =>
            channelSchema({
                botInPrivate: __(
                    'Bots can’t be in a private channel. Remove them, or choose another visibility.',
                ),
            }),
        [__],
    );
    const form = useForm<ChannelValues>({
        defaultValues: channelDefaults,
        resolver: zodResolver(schema),
    });
    const [bots, members, visibility] = useWatch({
        control: form.control,
        name: ['bots', 'members', 'visibility'],
    });

    React.useEffect(() => {
        if (open) form.reset(channelDefaults);
    }, [form, open]);

    // Says at once that a bot picked can't stay, and stops once it can.
    React.useEffect(() => {
        if (bots.length > 0) void form.trigger('members');
    }, [bots, form, /* effect dep */ members, /* effect dep */ visibility]);

    const onSubmit = async (values: ChannelValues) => {
        try {
            const res = await api.chatsPost(
                workspace!.id,
                toChannelInput(values),
            );
            opened(res.data as Chat);
        } catch (err) {
            getLogger('@busypeople/app/pages/workspace/chats:NewChannel').debug(
                'failed to create a channel',
                describeError(err),
            );
            const reason = privateFailure(err);
            if (reason) {
                form.setError('root', { message: privateMessage(reason) });
            } else if (
                !setServiceErrors(form, err, {
                    conflict: {
                        field: 'name',
                        message: __('A channel with this name already exists.'),
                    },
                })
            ) {
                form.setError('root', {
                    message: __('Failed to create the channel.'),
                });
            }
        }
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>{__('New channel')}</DialogTitle>
                    <DialogDescription>
                        {__(
                            'Channels gather people around a topic. You will be its admin.',
                        )}
                    </DialogDescription>
                </DialogHeader>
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
                        required
                    />
                    <FormTextarea
                        control={form.control}
                        label={__('Description')}
                        name="description"
                    />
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
                            // Needs encryption set up on this device.
                            ...(privateAvailable
                                ? [
                                      {
                                          label: __p(
                                              'chat-visibility',
                                              'Private: end-to-end encrypted, by invitation only',
                                          ),
                                          value: 'private',
                                      },
                                  ]
                                : []),
                        ]}
                    />
                    <FormSwitch
                        control={form.control}
                        label={__('Members can invite people')}
                        name="members_can_invite"
                    />
                    <FormField
                        control={form.control}
                        label={__('Members')}
                        name="members"
                    >
                        {({ field, id }) => (
                            <MemberPicks
                                // Bots hold no encryption keys.
                                bots={visibility !== 'private'}
                                id={id}
                                value={field.value}
                                onBotPicked={(bot) =>
                                    form.setValue('bots', [...bots, bot])
                                }
                                onChange={field.onChange}
                            />
                        )}
                    </FormField>
                    <DialogFooter>
                        <DialogClose asChild>
                            <Button type="button" variant="outline">
                                {__('Cancel')}
                            </Button>
                        </DialogClose>
                        <FormSubmit>{__('Create')}</FormSubmit>
                    </DialogFooter>
                </Form>
            </DialogContent>
        </Dialog>
    );
}

/** Creates a group: the people in it, and an optional name. */
export function NewGroupDialog({ onOpenChange, open }: IDialogProps) {
    const { __ } = useI18N();
    const access = usePrivateAccess();
    const privateMessage = usePrivateMessage();
    const { chats: api } = useAPI();
    const { workspace } = useWorkspace();
    const { chats: limits } = useWorkspaceSettings();
    const { getLogger } = useLogger();
    const opened = useOpenCreated(onOpenChange);
    const max = limits.groupMaxMembers;
    const schema = React.useMemo(
        () =>
            groupSchema(max, {
                tooFew: __('Pick at least two people.'),
                tooMany: __(
                    'A group can have at most %d people, you included.',
                    max,
                ),
            }),
        [__, max],
    );
    const form = useForm<GroupValues>({
        defaultValues: groupDefaults,
        resolver: zodResolver(schema),
    });

    React.useEffect(() => {
        if (open) form.reset(groupDefaults);
    }, [form, open]);

    const onSubmit = async (values: GroupValues) => {
        try {
            const res = await api.chatsPost(
                workspace!.id,
                toGroupInput(values),
            );
            opened(res.data as Chat);
        } catch (err) {
            getLogger('@busypeople/app/pages/workspace/chats:NewGroup').debug(
                'failed to create a group',
                describeError(err),
            );
            const reason = privateFailure(err);
            if (reason) {
                form.setError('root', { message: privateMessage(reason) });
            } else if (!setServiceErrors(form, err)) {
                form.setError('root', {
                    message: __('Failed to create the group.'),
                });
            }
        }
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>{__('New group')}</DialogTitle>
                    <DialogDescription>
                        {__(
                            'A group is a conversation between a few people, up to %d. Its messages and files are end-to-end encrypted; calls are not.',
                            max,
                        )}
                    </DialogDescription>
                </DialogHeader>
                {access === 'disabled' || access === 'setup' ? (
                    <PrivateAccessNotice
                        reason={access}
                        onNavigate={() => onOpenChange(false)}
                    />
                ) : (
                    <Form
                        className={cn('flex', 'flex-col', 'gap-4')}
                        form={form}
                        onSubmit={onSubmit}
                    >
                        <FormRootError />
                        <FormField
                            control={form.control}
                            label={__('People')}
                            name="members"
                            required
                        >
                            {({ field, id }) => (
                                <MemberPicks
                                    id={id}
                                    max={max - 1}
                                    value={field.value}
                                    onChange={field.onChange}
                                />
                            )}
                        </FormField>
                        <FormInput
                            control={form.control}
                            description={__(
                                'Optional: without one, the group shows its size.',
                            )}
                            label={__('Name')}
                            name="name"
                        />
                        <DialogFooter>
                            <DialogClose asChild>
                                <Button type="button" variant="outline">
                                    {__('Cancel')}
                                </Button>
                            </DialogClose>
                            <FormSubmit disabled={access !== 'ready'}>
                                {__('Create')}
                            </FormSubmit>
                        </DialogFooter>
                    </Form>
                )}
            </DialogContent>
        </Dialog>
    );
}

/**
 * Opens the direct chat with someone: picking a person opens the existing
 * chat, or creates it.
 */
export function NewDirectDialog({ onOpenChange, open }: IDialogProps) {
    const { __ } = useI18N();
    const { getLogger } = useLogger();
    const access = usePrivateAccess();
    const privateMessage = usePrivateMessage();
    const direct = useOpenDirect();
    const [error, setError] = React.useState<string | null>(null);

    React.useEffect(() => {
        if (open) setError(null);
    }, [open]);

    const start = (userId: string) => {
        setError(null);
        direct
            .open(userId)
            .then(() => onOpenChange(false))
            .catch((err: unknown) => {
                getLogger(
                    '@busypeople/app/pages/workspace/chats:NewDirect',
                ).debug('failed to open a direct chat', describeError(err));
                const reason = privateFailure(err);
                setError(
                    reason
                        ? privateMessage(reason)
                        : (getServiceError(err)?.message ??
                              __('Failed to open the conversation.')),
                );
            });
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>{__('New message')}</DialogTitle>
                    <DialogDescription>
                        {__(
                            'Pick the person to write to. Messages and files are end-to-end encrypted; calls are not.',
                        )}
                    </DialogDescription>
                </DialogHeader>
                {access === 'disabled' || access === 'setup' ? (
                    <PrivateAccessNotice
                        reason={access}
                        onNavigate={() => onOpenChange(false)}
                    />
                ) : (
                    <WorkspaceUserPicker
                        disabled={direct.busy || access !== 'ready'}
                        kind="person"
                        placeholder={__('Search for someone…')}
                        onPicked={(member) => start(member.user_id)}
                    />
                )}
                {error && (
                    <p
                        className={cn('text-destructive', 'text-sm')}
                        role="alert"
                    >
                        {error}
                    </p>
                )}
            </DialogContent>
        </Dialog>
    );
}
