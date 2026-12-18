import { MembersTab } from '@busypeople/app/pages/workspace/chats/details/members-tab';
import { NotificationsTab } from '@busypeople/app/pages/workspace/chats/details/notifications-tab';
import { SettingsTab } from '@busypeople/app/pages/workspace/chats/details/settings-tab';
import { useChatNames } from '@busypeople/app/pages/workspace/chats/use-chat-names';
import { useChatPermissions } from '@busypeople/app/pages/workspace/chats/use-chat-permissions';
import { describeError } from '@busypeople/lib/error/describe';
import type {
    ChatsChatOutput as Chat,
    ChatsChatOutputMembership as Membership,
} from '@busypeople/server/client/api';
import { Separator } from '@busypeople/ui/components/separator';
import {
    Sheet,
    SheetContent,
    SheetDescription,
    SheetHeader,
    SheetTitle,
} from '@busypeople/ui/components/sheet';
import {
    Tabs,
    TabsContent,
    TabsList,
    TabsTrigger,
} from '@busypeople/ui/components/tabs';
import useAPI from '@busypeople/ui/hooks/api/use';
import useChats from '@busypeople/ui/hooks/chats/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

interface IChatDetailsProps {
    chat: Chat;
    /** The chat changed (settings, members, preferences). */
    onChange: (chat: Chat) => void;
    onOpenChange: (open: boolean) => void;
    open: boolean;
}

/**
 * A chat's details in a side panel: its members, its settings, and the
 * user's notifications for it. Each tab shows only what the user may do.
 */
export function ChatDetails({
    chat,
    onChange,
    onOpenChange,
    open,
}: IChatDetailsProps) {
    const { __ } = useI18N();
    const { workspaceAdmin } = useChats();
    const { chats: api } = useAPI();
    const { workspace } = useWorkspace();
    const { getLogger } = useLogger();
    const name = useChatNames([chat]);
    // A read-only workspace: nothing to change, the settings tab gone.
    const can = useChatPermissions()(chat, { workspaceAdmin });
    const membership = chat.membership;
    // Settings only for who manages something (a channel's or the
    // workspace's admins, a group's members renaming it); otherwise leaving
    // goes under the notifications.
    const settings = can.rename || can.settings || can.archive || can.delete;
    const leaveOnly = !settings && can.leave;

    // Members changed: read the chat again for its member count.
    const reload = () => {
        if (!workspace) return;
        api.chatsIdGet(workspace.id, chat.id)
            .then((res) => onChange(res.data as Chat))
            .catch((err: unknown) =>
                getLogger(
                    '@busypeople/app/pages/workspace/chats:details',
                ).debug('failed to reload a chat', {
                    chat: chat.id,
                    ...describeError(err),
                }),
            );
    };

    return (
        <Sheet open={open} onOpenChange={onOpenChange}>
            <SheetContent className={cn('overflow-y-auto', 'sm:max-w-md')}>
                <SheetHeader>
                    <SheetTitle>{name(chat)}</SheetTitle>
                    <SheetDescription>
                        {chat.description || __('Chat details')}
                    </SheetDescription>
                </SheetHeader>
                <Tabs className={cn('px-4', 'pb-4')} defaultValue="members">
                    <TabsList>
                        <TabsTrigger value="members">
                            {__('Members')}
                        </TabsTrigger>
                        {settings && (
                            <TabsTrigger value="settings">
                                {__('Settings')}
                            </TabsTrigger>
                        )}
                        {membership && (
                            <TabsTrigger value="notifications">
                                {__('Notifications')}
                            </TabsTrigger>
                        )}
                    </TabsList>
                    <TabsContent className={cn('pt-2')} value="members">
                        <MembersTab
                            can={can}
                            chat={chat}
                            onMembersChanged={reload}
                        />
                    </TabsContent>
                    {settings && (
                        <TabsContent className={cn('pt-2')} value="settings">
                            <SettingsTab
                                can={can}
                                chat={chat}
                                onChange={onChange}
                            />
                        </TabsContent>
                    )}
                    {membership && (
                        <TabsContent
                            className={cn('pt-2')}
                            value="notifications"
                        >
                            <NotificationsTab
                                chat={{
                                    ...chat,
                                    membership: membership as Membership,
                                }}
                                onChange={onChange}
                            />
                            {leaveOnly && (
                                <>
                                    <Separator className={cn('my-4')} />
                                    <SettingsTab
                                        can={{ ...can, leave: true }}
                                        chat={chat}
                                        onChange={onChange}
                                    />
                                </>
                            )}
                        </TabsContent>
                    )}
                </Tabs>
            </SheetContent>
        </Sheet>
    );
}
