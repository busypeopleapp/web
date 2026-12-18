import { DEFAULT_CALENDAR_SETTINGS } from '@busypeople/lib/calendars/settings';
import { DEFAULT_CHAT_SETTINGS } from '@busypeople/lib/chats/settings';
import { DEFAULT_DOCUMENT_SETTINGS } from '@busypeople/lib/documents/settings';
import { DEFAULT_GUEST_SETTINGS } from '@busypeople/lib/guests/settings';
import { DEFAULT_MEMBER_NAMING } from '@busypeople/lib/members/naming';
import type { IWorkspaceSettingsValue } from '@busypeople/ui/hooks/workspace-settings/context';

export default {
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
    reload: () => undefined,
    showAIContent: false,
} as IWorkspaceSettingsValue;
