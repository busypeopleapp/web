import React from 'react';

import {
    AuthApi,
    CalendarsApi,
    CallsApi,
    ChatsApi,
    DocumentsApi,
    E2eeApi,
    ExportsApi,
    FilesApi,
    FormsApi,
    GuestsApi,
    HomeApi,
    IntegrationsApi,
    LicencesApi,
    NotificationsApi,
    OauthApi,
    ProjectsApi,
    PlansApi,
    ProjectGroupsApi,
    RealtimeApi,
    SessionsApi,
    SettingsApi,
    StoragesApi,
    UsersApi,
    ValidationsApi,
    WorkspacesApi,
} from '@busypeople/server/client/api';
import defaultValue from '@busypeople/ui/hooks/api/default';

export interface IAPIValue {
    /** Sign-in at social providers: their state for instance admins, link and re-authentication starts. */
    auth: AuthApi;
    /**
     * Chats API.
     */
    calendars: CalendarsApi;
    /** The servers of the calls (SFU, TURN) and their keys, for instance admins. */
    calls: CallsApi;
    chats: ChatsApi;
    /** Documents: pages, folders, links, versions, descriptions. */
    documents: DocumentsApi;
    /** End-to-end encryption: identities, devices, key packages, links. */
    e2ee: E2eeApi;
    /** Exports of the user's own data (or a member's, for instance admins). */
    exports: ExportsApi;
    /**
     * Files API.
     */
    files: FilesApi;
    /** The forms the user opened from the buttons of bots' messages. */
    forms: FormsApi;
    /** Everyone from outside the workspace invited to it, for its admins. */
    guests: GuestsApi;
    /**
     * Home and Pulse summaries.
     */
    home: HomeApi;
    /**
     * The workspace's integrations, for its admins.
     */
    integrations: IntegrationsApi;
    licences: LicencesApi;
    /**
     * The user's notifications.
     */
    notifications: NotificationsApi;
    /**
     * OAuth API: the consent to AI apps (MCP) and the user's connected apps.
     */
    oauth: OauthApi;
    /**
     * Plans API: the usage limits instance admins assign to workspaces.
     */
    plans: PlansApi;
    /**
     * Project groups API: groups of projects, their members and admins.
     */
    projectGroups: ProjectGroupsApi;
    /**
     * Projects API.
     */
    projects: ProjectsApi;
    /**
     * API is ready to serve.
     */
    ready: boolean;
    /**
     * Realtime API: socket tickets and presence.
     */
    realtime: RealtimeApi;
    /**
     * Base URL of the API server, without a trailing slash.
     */
    serverURL: string;
    /**
     * Sessions API.
     */
    sessions: SessionsApi;
    /**
     * Settings API.
     */
    settings: SettingsApi;
    /**
     * Storages API.
     */
    storages: StoragesApi;
    /**
     * Users API.
     */
    users: UsersApi;
    /**
     * Validations API.
     */
    validations: ValidationsApi;
    /**
     * Workspaces API.
     */
    workspaces: WorkspacesApi;
}

/**
 * React context holding the configured BusyPeople API instances.
 */
const APIContext = React.createContext<IAPIValue>(defaultValue);
APIContext.displayName = '@busypeople/ui/api';
export default APIContext;
