import React from 'react';

import type { ICalendarSettings } from '@busypeople/lib/calendars/settings';
import type { IChatSettings } from '@busypeople/lib/chats/settings';
import type { IDocumentSettings } from '@busypeople/lib/documents/settings';
import type { IGuestSettings } from '@busypeople/lib/guests/settings';
import type { IMemberNaming } from '@busypeople/lib/members/naming';
import defaultValue from '@busypeople/ui/hooks/workspace-settings/default';

export interface IWorkspaceSettingsValue {
    /** The calendar switches, off until read. */
    calendars: ICalendarSettings;
    /** The chat limits and switches, the server's defaults until read. */
    chats: IChatSettings;
    /**
     * Members add custom emoji and delete their own
     * (`workspace.custom_emoji_members`), off until read. Admins always can.
     */
    customEmojiMembers: boolean;
    /** The document switches (co-editing, comments), on until read. */
    documents: IDocumentSettings;
    /** Whether people without an account can be given access. */
    guests: IGuestSettings;
    /**
     * How to reach the instance administrators, as they wrote it (free
     * text): for workspace admins only, when the instance gives one.
     */
    instanceContact?: string;
    /**
     * The workspace's plan includes MCP (the `available` flag of
     * `mcp.enabled`), not until read.
     */
    mcpAvailable: boolean;
    /**
     * Members may connect AI apps through MCP (`mcp.enabled`), off until
     * read. The plan may still leave MCP out (`mcpAvailable`).
     */
    mcpEnabled: boolean;
    /**
     * Members have profile pictures (`workspace.member_pictures`), on until
     * read. Off: initials everywhere, no picture controls.
     */
    memberPictures: boolean;
    /** Which names members have (civility, nickname), on until read. */
    members: IMemberNaming;
    /** The settings were read (or failed to be: defaults kept). */
    ready: boolean;
    /** Reads them again (after a change made here). */
    reload: () => void;
    /**
     * Mark the content AI apps wrote (`mcp.show_ai_content`), off until
     * read. Off: nothing about AI apps is shown.
     */
    showAIContent: boolean;
}

const WorkspaceSettingsContext =
    React.createContext<IWorkspaceSettingsValue>(defaultValue);
WorkspaceSettingsContext.displayName = '@busypeople/ui/workspace-settings';

export default WorkspaceSettingsContext;
