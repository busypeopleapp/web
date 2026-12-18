import React from 'react';

import {
    DEFAULT_CALENDAR_SETTINGS,
    parseCalendarSettings,
} from '@busypeople/lib/calendars/settings';
import {
    DEFAULT_CHAT_SETTINGS,
    parseChatSettings,
} from '@busypeople/lib/chats/settings';
import {
    DEFAULT_DOCUMENT_SETTINGS,
    parseDocumentSettings,
} from '@busypeople/lib/documents/settings';
import { parseCustomEmojiMembers } from '@busypeople/lib/emoji/custom';
import {
    DEFAULT_GUEST_SETTINGS,
    parseGuestSettings,
} from '@busypeople/lib/guests/settings';
import {
    parseMCPAvailable,
    parseMCPEnabled,
    parseShowAIContent,
} from '@busypeople/lib/mcp/access';
import {
    DEFAULT_MEMBER_NAMING,
    parseMemberNaming,
} from '@busypeople/lib/members/naming';
import { parseMemberPictures } from '@busypeople/lib/members/pictures';
import useAPI from '@busypeople/ui/hooks/api/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import WorkspaceSettingsContext, {
    type IWorkspaceSettingsValue,
} from '@busypeople/ui/hooks/workspace-settings/context';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';

/**
 * Reads the current workspace's settings (`GET /workspaces/settings`,
 * readable by every member) and provides them through
 * {@link WorkspaceSettingsContext}. Keeps the server's defaults when they
 * can't be read.
 */
export default function WorkspaceSettingsProvider({
    children,
}: React.PropsWithChildren) {
    const { ready: apiReady, workspaces: api } = useAPI();
    const { workspace } = useWorkspace();
    const { getLogger } = useLogger();
    const [round, setRound] = React.useState(0);
    const reload = React.useCallback(() => setRound((r) => r + 1), []);
    const [value, setValue] = React.useState<
        Omit<IWorkspaceSettingsValue, 'reload'>
    >({
        calendars: DEFAULT_CALENDAR_SETTINGS,
        chats: DEFAULT_CHAT_SETTINGS,
        customEmojiMembers: false,
        documents: DEFAULT_DOCUMENT_SETTINGS,
        guests: DEFAULT_GUEST_SETTINGS,
        mcpAvailable: false,
        mcpEnabled: false,
        memberPictures: true,
        members: DEFAULT_MEMBER_NAMING,
        ready: false,
        showAIContent: false,
    });

    const workspaceId = workspace?.id;
    React.useEffect(() => {
        if (!apiReady || !workspaceId) return;
        let cancelled = false;
        api.workspacesSettingsGet(workspaceId)
            .then((res) => {
                if (cancelled) return;
                setValue({
                    calendars: parseCalendarSettings(res.data.list),
                    chats: parseChatSettings(res.data.list),
                    customEmojiMembers: parseCustomEmojiMembers(res.data.list),
                    documents: parseDocumentSettings(res.data.list),
                    guests: parseGuestSettings(res.data.list),
                    instanceContact: res.data.instance_contact || undefined,
                    mcpAvailable: parseMCPAvailable(res.data.list),
                    mcpEnabled: parseMCPEnabled(res.data.list),
                    memberPictures: parseMemberPictures(res.data.list),
                    members: parseMemberNaming(res.data.list),
                    ready: true,
                    showAIContent: parseShowAIContent(res.data.list),
                });
            })
            .catch((err: Error) => {
                if (cancelled) return;
                // The HTTP layer already warned: keep the defaults.
                getLogger('@busypeople/ui/hooks/workspace-settings').debug(
                    'workspace settings unavailable, using defaults',
                    { message: err.message },
                );
                setValue({
                    calendars: DEFAULT_CALENDAR_SETTINGS,
                    chats: DEFAULT_CHAT_SETTINGS,
                    customEmojiMembers: false,
                    documents: DEFAULT_DOCUMENT_SETTINGS,
                    guests: DEFAULT_GUEST_SETTINGS,
                    mcpAvailable: false,
                    mcpEnabled: false,
                    memberPictures: true,
                    members: DEFAULT_MEMBER_NAMING,
                    ready: true,
                    showAIContent: false,
                });
            });
        return () => {
            cancelled = true;
        };
    }, [api, apiReady, getLogger, /* effect dep */ round, workspaceId]);

    const provided = React.useMemo(
        () => ({ ...value, reload }),
        [reload, value],
    );
    return (
        <WorkspaceSettingsContext.Provider value={provided}>
            {children}
        </WorkspaceSettingsContext.Provider>
    );
}
