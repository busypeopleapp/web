import React from 'react';

import { isNullOrUndefinedOrEmptyString } from '@busypeople/lib/assertions/empty';
import {
    sessionEndReason,
    shownEndReason,
} from '@busypeople/lib/auth/session-end';
import {
    getEndReason,
    getServiceErrorMessage,
    getErrorMethod,
    isEmailDomainNotAllowedError,
    isMfaEnrollmentRequiredError,
    isMfaRequiredError,
    isSignInMethodRevokedError,
    isSaaSManagedError,
    isSessionEndedError,
    isSessionWrongWorkspaceError,
    isWorkspaceLockedError,
    isWorkspaceReadOnlyError,
} from '@busypeople/lib/error/service.error';
import { CLIENT_HEADER } from '@busypeople/lib/http/client-header';
import {
    createLoggedAxios,
    type HTTPClient,
} from '@busypeople/lib/http/logged-axios';
import {
    hintsWorkspaceGone,
    WORKSPACE_HEADER,
} from '@busypeople/lib/http/workspace-gone';
import { reportOutsideWorkHours } from '@busypeople/lib/work-hours/refusals';
import { ILocale } from '@busypeople/locales/types/locale';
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
import type { BaseAPI } from '@busypeople/server/client/base';
import { Configuration as APIConfiguration } from '@busypeople/server/client/configuration';
import APIContext from '@busypeople/ui/hooks/api/context';
import useAuth from '@busypeople/ui/hooks/auth/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useTransport from '@busypeople/ui/hooks/transport/use';
import { Workspace } from '@busypeople/ui/hooks/workspace/context';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';

import { toast } from 'sonner';

/** Shows `message` as the platform does (`ITransport.showError`), or in a toast. */
function showAPIError(
    show: ((message: string) => void) | undefined,
    message: string,
) {
    if (show) show(message);
    else toast.error(message);
}

interface IAPIProviderProps extends React.PropsWithChildren {
    /**
     * What the client is, sent on every request in {@link CLIENT_HEADER}
     * (`web/1.2.3`).
     *
     * @defaultValue Not sent.
     */
    client?: string;
    /**
     * Adjusts the HTTP client every API instance shares, once, when it's
     * created (a development mock of endpoints the server doesn't serve
     * yet…).
     */
    configureHTTP?: (http: HTTPClient) => void;
    /**
     * Base URL of the API server.
     *
     * @defaultValue 'https://api.busypeople.app'
     */
    serverURL?: string;
}

/**
 * Provides configured BusyPeople API instances via {@link APIContext}.
 *
 * Reads the current locale and auth token from their respective providers
 * and reconfigures the API clients whenever they change. When the platform
 * owns the session (`ITransport.session`), no token: its `adapter` signs
 * the requests.
 */
export default function Provider({
    children,
    client,
    configureHTTP,
    serverURL = 'https://api.busypeople.app',
}: React.PropsWithChildren<IAPIProviderProps>) {
    const { locale } = useI18N();
    const {
        expire,
        ready: authReady,
        requireEnrollment,
        session,
        signedIn,
        user,
    } = useAuth();
    const { recheck, setState, workspace } = useWorkspace();
    const { getLogger } = useLogger();
    const { adapter, session: source, showError } = useTransport();
    // The bearer token the requests carry: none when the platform owns the
    // session.
    const token = source ? undefined : session?.token;
    // The latest recheck and membership probe, for the interceptor made
    // once.
    const recheckRef = React.useRef(recheck);
    const isMemberRef = React.useRef<(() => Promise<unknown>) | undefined>(
        undefined,
    );
    const setStateRef = React.useRef(setState);
    // The latest way to end the session, and whether there is one.
    const expireRef = React.useRef(expire);
    const requireEnrollmentRef = React.useRef(requireEnrollment);
    // The platform's way to show an error, or a toast.
    const showErrorRef = React.useRef(showError);
    const signedInRef = React.useRef(false);
    React.useEffect(() => {
        recheckRef.current = recheck;
        setStateRef.current = setState;
        expireRef.current = expire;
        requireEnrollmentRef.current = requireEnrollment;
        showErrorRef.current = showError;
        signedInRef.current = signedIn;
    }, [expire, recheck, requireEnrollment, setState, showError, signedIn]);

    // One axios instance for every API client, so every request is logged
    // and every refusal outside working hours explained.
    const http = React.useMemo(() => {
        const instance = createLoggedAxios(
            getLogger('@busypeople/ui/hooks/api:http'),
            adapter,
        );
        instance.interceptors.response.use(undefined, reportOutsideWorkHours);
        // A `404` or `403` on a request made in the workspace: it may be
        // the workspace itself that went away (deleted, or the user removed
        // from it). Looked up again.
        instance.interceptors.response.use(undefined, (error: unknown) => {
            if (hintsWorkspaceGone(error)) {
                recheckRef.current?.(isMemberRef.current);
            }
            return Promise.reject(error);
        });
        // The workspace's state changed while the app was open: a write
        // refused in a read-only workspace (something left enabled) is
        // said in a toast, not as a failure of the screen; a locked one
        // shows the locked page.
        instance.interceptors.response.use(undefined, (error: unknown) => {
            if (isWorkspaceReadOnlyError(error)) {
                showAPIError(
                    showErrorRef.current,
                    getServiceErrorMessage(error),
                );
                setStateRef.current?.('read_only');
            } else if (isWorkspaceLockedError(error)) {
                setStateRef.current?.('locked');
            }
            return Promise.reject(error);
        });
        // The session refused on any request: ended (signed out elsewhere,
        // a password change), opened in another workspace (cleared silently), its user's email domain no longer allowed
        // there, a second factor it did not pass, or a sign-in method the
        // workspace turned off (the login page says so). One that must add a second factor first is kept, for that
        // only.
        instance.interceptors.response.use(undefined, (error: unknown) => {
            if (signedInRef.current) {
                if (isSessionEndedError(error)) {
                    // Ended elsewhere, or with a password change: said on
                    // the sign-in page, but for a sign-out of its own.
                    expireRef.current(
                        shownEndReason(sessionEndReason(getEndReason(error))),
                    );
                } else if (isEmailDomainNotAllowedError(error)) {
                    expireRef.current('email_domain_not_allowed');
                } else if (isMfaRequiredError(error)) {
                    expireRef.current('mfa_required');
                } else if (isSignInMethodRevokedError(error)) {
                    expireRef.current(
                        'sign_in_method_revoked',
                        getErrorMethod(error) ?? undefined,
                    );
                } else if (isSessionWrongWorkspaceError(error)) {
                    expireRef.current();
                } else if (isMfaEnrollmentRequiredError(error)) {
                    requireEnrollmentRef.current();
                }
            }
            return Promise.reject(error);
        });
        // A plan or workspace the SaaS manages, changed by an instance
        // admin (something left enabled): said in a toast; the screen
        // refreshes the object.
        instance.interceptors.response.use(undefined, (error: unknown) => {
            if (isSaaSManagedError(error)) {
                showAPIError(
                    showErrorRef.current,
                    getServiceErrorMessage(error),
                );
            }
            return Promise.reject(error);
        });
        configureHTTP?.(instance);
        return instance;
    }, [adapter, configureHTTP, getLogger]);

    const [ready, setReady] = React.useState(false);
    const [cfg, setCFG] = React.useState(
        buildConfig(serverURL, locale, client, token),
    );

    // On serverURL, locale or auth change, reconfigure APIs.
    React.useEffect(() => {
        if (!authReady) {
            return;
        }
        const configuration = buildConfig(
            serverURL,
            locale,
            client,
            token,
            workspace,
        );
        getLogger('@busypeople/ui/hooks/api:useEffect').debug(
            'updating API configuration',
            {
                authenticated: signedIn,
                locale: locale.code,
                serverURL,
                workspace: workspace?.id,
            },
        );

        setCFG(configuration);
        window.setTimeout(() => setReady(true), 300);
    }, [
        locale,
        // A new session (signed in again) builds the clients again.
        /* effect dep */ session,
        serverURL,
        client,
        getLogger,
        authReady,
        signedIn,
        token,
        workspace,
    ]);

    const value = React.useMemo(() => {
        // Every generated client takes the same arguments.
        const create = <T,>(
            API: new (...args: ConstructorParameters<typeof BaseAPI>) => T,
        ) => new API(cfg, undefined, http);

        return {
            auth: create(AuthApi),
            calendars: create(CalendarsApi),
            calls: create(CallsApi),
            chats: create(ChatsApi),
            documents: create(DocumentsApi),
            e2ee: create(E2eeApi),
            exports: create(ExportsApi),
            files: create(FilesApi),
            forms: create(FormsApi),
            guests: create(GuestsApi),
            home: create(HomeApi),
            integrations: create(IntegrationsApi),
            licences: create(LicencesApi),
            notifications: create(NotificationsApi),
            oauth: create(OauthApi),
            plans: create(PlansApi),
            projectGroups: create(ProjectGroupsApi),
            projects: create(ProjectsApi),
            ready,
            realtime: create(RealtimeApi),
            serverURL: cfg.basePath ?? serverURL,
            sessions: create(SessionsApi),
            settings: create(SettingsApi),
            storages: create(StoragesApi),
            users: create(UsersApi),
            validations: create(ValidationsApi),
            workspaces: create(WorkspacesApi),
        };
    }, [cfg, http, ready, serverURL]);

    // Whether the user is still a member of the open workspace: a request
    // any member may make. Not for instance admins, who may look into a
    // workspace without being a member.
    const workspaceId = workspace?.id;
    const workspacesAPI = value.workspaces;
    const instanceAdmin = !!user?.instance_admin;
    React.useEffect(() => {
        isMemberRef.current =
            workspaceId && !instanceAdmin
                ? () => workspacesAPI.workspacesWorkHoursGet(workspaceId)
                : undefined;
    }, [instanceAdmin, workspaceId, workspacesAPI]);

    return <APIContext.Provider value={value}>{children}</APIContext.Provider>;
}

/**
 * Builds a API configuration with the given base URL, locale and client
 * headers, and optional bearer token.
 */
function buildConfig(
    serverURL: string,
    locale: ILocale,
    client?: string,
    token?: string,
    workspace?: Workspace,
): APIConfiguration {
    const cfg = new APIConfiguration();

    cfg.basePath = serverURL.replace(/\/+$/, '');
    cfg.baseOptions.headers = {
        'x-busypeople-locale': locale.code,
    };

    if (!isNullOrUndefinedOrEmptyString(client)) {
        cfg.baseOptions.headers[CLIENT_HEADER] = client;
    }

    if (!isNullOrUndefinedOrEmptyString(token)) {
        cfg.baseOptions.headers['authorization'] = `Bearer ${token}`;
    }
    if (!isNullOrUndefinedOrEmptyString(workspace)) {
        cfg.baseOptions.headers[WORKSPACE_HEADER] = workspace.id;
    }
    return cfg;
}
