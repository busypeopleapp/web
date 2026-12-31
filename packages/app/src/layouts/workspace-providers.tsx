import React from 'react';
import { useNavigate } from 'react-router';

import { referenceHref } from '@busypeople/app/layouts/reference-href';
import { RouterLink } from '@busypeople/app/layouts/router-link';
import { useIsWorkspaceAdmin } from '@busypeople/app/layouts/use-workspace-admin';
import { useChatNames } from '@busypeople/app/pages/workspace/chats/use-chat-names';
import usePlatform from '@busypeople/app/platform/use';
import { pagePath } from '@busypeople/lib/documents/links';
import BotFormsProvider from '@busypeople/ui/hooks/bot-forms/provider';
import CalendarsProvider from '@busypeople/ui/hooks/calendars/provider';
import CameraEffectsProvider from '@busypeople/ui/hooks/calls/camera-provider';
import CallsProvider from '@busypeople/ui/hooks/calls/provider';
import ChatsProvider from '@busypeople/ui/hooks/chats/provider';
import BackupProvider from '@busypeople/ui/hooks/e2ee-backup/provider';
import E2EEProvider from '@busypeople/ui/hooks/e2ee/provider';
import CustomEmojiProvider from '@busypeople/ui/hooks/emoji/provider';
import NotificationsProvider from '@busypeople/ui/hooks/notifications/provider';
import PrivateChatsProvider from '@busypeople/ui/hooks/private-chats/provider';
import RealtimeProvider from '@busypeople/ui/hooks/realtime/provider';
import ReferencesProvider from '@busypeople/ui/hooks/references/provider';
import WorkHoursProvider from '@busypeople/ui/hooks/work-hours/provider';
import WorkspaceSettingsProvider from '@busypeople/ui/hooks/workspace-settings/provider';

/**
 * A workspace's providers, around its pages (the dashboard) or what the
 * platform renders itself (`WorkspaceRoot`): realtime, emoji, E2EE,
 * settings, work hours, calendars, chats, backup, private chats, calls
 * (with the camera's effects), references, notifications, the forms of
 * bots' messages. Inside a
 * router: links and the emoji's management page go through it. Calls run
 * where the platform says (its `openCall`), here otherwise.
 */
export function WorkspaceProviders({
    children,
    ring = true,
}: React.PropsWithChildren<{
    /** Whether calls ring here (see `CallsProvider`). */
    ring?: boolean;
}>) {
    // Chats follow the server: a workspace admin by membership only.
    const isChatsAdmin = useIsWorkspaceAdmin({ instanceAdmins: false });
    const { openCall, pageURL, ringing } = usePlatform();
    // Names a ringing call's chat for the platform: never a direct chat
    // (named after the caller), so no member to look up.
    const chatName = useChatNames([]);
    const navigate = useNavigate();
    const manageEmoji = React.useCallback(
        () => void navigate('/workspace/emoji'),
        [navigate],
    );
    // The links written in documents: to a page of this workspace, or not.
    const openPage = React.useCallback(
        (path: string) => void navigate(path),
        [navigate],
    );
    const pageOf = React.useCallback(
        (href: string) => pagePath(href, pageURL('/')),
        [pageURL],
    );
    return (
        <RealtimeProvider>
            <CustomEmojiProvider manage={manageEmoji}>
                <E2EEProvider>
                    <WorkspaceSettingsProvider>
                        <WorkHoursProvider>
                            <CalendarsProvider>
                                <ChatsProvider workspaceAdmin={isChatsAdmin}>
                                    <BackupProvider>
                                        <PrivateChatsProvider>
                                            <CameraEffectsProvider>
                                                <CallsProvider
                                                    chatName={chatName}
                                                    openCall={openCall}
                                                    ring={ring}
                                                    ringing={ringing}
                                                >
                                                    <ReferencesProvider
                                                        href={referenceHref}
                                                        linkComponent={
                                                            RouterLink
                                                        }
                                                        openPage={openPage}
                                                        pageOf={pageOf}
                                                    >
                                                        <NotificationsProvider>
                                                            <BotFormsProvider>
                                                                {children}
                                                            </BotFormsProvider>
                                                        </NotificationsProvider>
                                                    </ReferencesProvider>
                                                </CallsProvider>
                                            </CameraEffectsProvider>
                                        </PrivateChatsProvider>
                                    </BackupProvider>
                                </ChatsProvider>
                            </CalendarsProvider>
                        </WorkHoursProvider>
                    </WorkspaceSettingsProvider>
                </E2EEProvider>
            </CustomEmojiProvider>
        </RealtimeProvider>
    );
}
