import React from 'react';
import { useNavigate } from 'react-router';

import { RouterLink } from '@busypeople/app/layouts/router-link';
import { useIsWorkspaceAdmin } from '@busypeople/app/layouts/use-workspace-admin';
import { eventPath } from '@busypeople/app/pages/workspace/calendar/paths';
import { useChatNames } from '@busypeople/app/pages/workspace/chats/use-chat-names';
import {
    documentPath,
    folderPath,
} from '@busypeople/app/pages/workspace/docs/use-docs';
import {
    projectPath,
    taskShortPath,
} from '@busypeople/app/pages/workspace/projects/project-tab';
import usePlatform from '@busypeople/app/platform/use';
import { pagePath } from '@busypeople/lib/documents/links';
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
import type { ReferenceHref } from '@busypeople/ui/hooks/references/context';
import ReferencesProvider from '@busypeople/ui/hooks/references/provider';
import WorkHoursProvider from '@busypeople/ui/hooks/work-hours/provider';
import WorkspaceSettingsProvider from '@busypeople/ui/hooks/workspace-settings/provider';

/** Where the chip of an item a document refers to leads. */
const referenceHref: ReferenceHref = (kind, id, value) => {
    switch (kind) {
        case 'document': {
            // Descriptions are shown in their task or milestone; comments
            // can't be opened on their own.
            const profile = (value as { profile?: string }).profile;
            if (profile === 'comment') return null;
            return profile && profile !== 'page'
                ? `${documentPath(id)}/open`
                : documentPath(id);
        }
        case 'folder':
            return folderPath(id);
        case 'project': {
            const slug = (value as { slug?: string }).slug;
            return slug ? projectPath(slug) : null;
        }
        case 'task': {
            const number = (value as { number?: number }).number;
            return number ? taskShortPath(number) : null;
        }
        case 'message': {
            // A thread's reply opens in its thread.
            const { chat, thread_root: root } = value as {
                chat?: { id: string };
                thread_root?: null | string;
            };
            if (!chat) return null;
            // No message (a chat's reminder): the chat itself.
            if (!id) return `/chats/${chat.id}`;
            return root
                ? `/chats/${chat.id}?message=${root}&thread=${root}`
                : `/chats/${chat.id}?message=${id}`;
        }
        case 'event': {
            const calendar = (value as { calendar?: null | string }).calendar;
            return calendar ? eventPath(calendar, id) : null;
        }
        default:
            return null;
    }
};

/**
 * A workspace's providers, around its pages (the dashboard) or what the
 * platform renders itself (`WorkspaceRoot`): realtime, emoji, E2EE,
 * settings, work hours, calendars, chats, backup, private chats, calls
 * (with the camera's effects), references, notifications. Inside a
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
                                                            {children}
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
