import * as React from 'react';

import type { AppHost } from '@busypeople/lib/domains/hosts';
import type { HTTPClient } from '@busypeople/lib/http/logged-axios';
import type { IAsyncStorer } from '@busypeople/lib/storage/asyncStorer';
import type { IStorer } from '@busypeople/lib/storage/storer';
import APIProvider from '@busypeople/ui/hooks/api/provider';
import useAPI from '@busypeople/ui/hooks/api/use';
import AsyncStorageProvider from '@busypeople/ui/hooks/async-storage/provider';
import AuthProvider from '@busypeople/ui/hooks/auth/provider';
import useAuth from '@busypeople/ui/hooks/auth/use';
import BPContext from '@busypeople/ui/hooks/bp/context';
import HeaderProvider from '@busypeople/ui/hooks/header/provider';
import I18NProvider from '@busypeople/ui/hooks/i18n/provider';
import LoggerProvider from '@busypeople/ui/hooks/logger/provider';
import PublicSettingsProvider from '@busypeople/ui/hooks/public-settings/provider';
import StorageProvider from '@busypeople/ui/hooks/storage/provider';
import {
    type IThemeContextValue,
    type Theme,
    ThemeContext,
} from '@busypeople/ui/hooks/theme/context';
import { ThemeProvider } from '@busypeople/ui/hooks/theme/provider';
import WSProvider from '@busypeople/ui/hooks/workspace/provider';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';

import type { Logger } from 'tslog';

interface IBusypeopleProviderProps {
    /**
     * Domain of application.
     *
     * @defaultValue 'busypeople.app'
     */
    appDomain?: string;
    /**
     * Where what's too big or too structured for `storer` is kept (the
     * platform's database: SQLite in the mobile app).
     *
     * @defaultValue IndexedDB, or memory without it.
     */
    asyncStorer?: IAsyncStorer;
    /**
     * What the client is, sent on every API request (`web/1.2.3`, see
     * `CLIENT_HEADER`).
     *
     * @defaultValue Not sent.
     */
    client?: string;
    /**
     * Adjusts the HTTP client of the API instances, once (see
     * `APIProvider`).
     */
    configureHTTP?: (http: HTTPClient) => void;
    /**
     * Default theme when no stored preference exists.
     *
     * @defaultValue 'system'
     */
    defaultTheme?: Theme;
    /**
     * What is open: a workspace, by its slug, or the instance's own pages.
     */
    host: AppHost;
    /**
     * Application logger instance.
     *
     * @defaultValue No logger.
     */
    logger?: Logger<unknown>;
    /**
     * Base URL of the API server.
     *
     * @defaultValue 'https://api.busypeople.app'
     */
    serverURL?: string;
    /**
     * Whether this tree sets the page's time zone (Luxon's, one for the
     * page) to the user's. Several workspaces' trees in one page (the
     * desktop app): only the one shown does.
     *
     * @defaultValue true
     */
    setsTimeZone?: boolean;
    /**
     * Keeps this tree's stored keys apart from those of the other trees
     * sharing the page's origin (several workspaces in the desktop app):
     * the workspace's id there. The device's preferences (theme,
     * language…) stay shared.
     *
     * @defaultValue None: the keys as they are (a browser tab, alone on
     * its workspace's origin).
     */
    storageScope?: string;
    /**
     * Where the app keeps what it remembers (the platform's store: MMKV in
     * the mobile app).
     *
     * @defaultValue The browser's local storage, or memory without it.
     */
    storer?: IStorer;
    /**
     * The theme, as the platform has it (the system's, in the mobile app),
     * for `useTheme`: no `ThemeProvider` then, which follows the browser's
     * color scheme and sets the page's `dark` class.
     *
     * @defaultValue A `ThemeProvider` (`defaultTheme`, the choice kept in
     * storage).
     */
    theme?: IThemeContextValue;
}

/**
 * Inner component that reads ready state from all providers and exposes
 * the aggregated value through {@link BPContext}.
 */
function BusypeopleReady({ children }: React.PropsWithChildren) {
    const { ready: apiReady } = useAPI();
    const { ready: authReady } = useAuth();
    const { ready: wsReady } = useWorkspace();

    const value = React.useMemo(
        () => ({ ready: apiReady && authReady && wsReady }),
        [apiReady, authReady, wsReady],
    );

    return <BPContext.Provider value={value}>{children}</BPContext.Provider>;
}

/** The platform's theme when it gives one, else a `ThemeProvider`. */
function ThemeOf({
    children,
    defaultTheme,
    theme,
}: React.PropsWithChildren<{
    defaultTheme?: Theme;
    theme?: IThemeContextValue;
}>) {
    if (theme) {
        return (
            <ThemeContext.Provider value={theme}>
                {children}
            </ThemeContext.Provider>
        );
    }
    return (
        <ThemeProvider defaultTheme={defaultTheme}>{children}</ThemeProvider>
    );
}

/**
 * Global provider that composes all hook providers in the required order
 * and exposes an aggregated `ready` state via {@link BPContext}.
 */
function BusypeopleProvider(
    props: React.PropsWithChildren<IBusypeopleProviderProps>,
) {
    return (
        <LoggerProvider logger={props.logger}>
            <StorageProvider scope={props.storageScope} storer={props.storer}>
                <AsyncStorageProvider storer={props.asyncStorer}>
                    <I18NProvider>
                        <WSProvider
                            appDomain={props.appDomain}
                            host={props.host}
                            serverURL={props.serverURL}
                        >
                            <AuthProvider
                                client={props.client}
                                serverURL={props.serverURL}
                                setsTimeZone={props.setsTimeZone}
                            >
                                <APIProvider
                                    client={props.client}
                                    configureHTTP={props.configureHTTP}
                                    serverURL={props.serverURL}
                                >
                                    <PublicSettingsProvider>
                                        <ThemeOf
                                            defaultTheme={props.defaultTheme}
                                            theme={props.theme}
                                        >
                                            <HeaderProvider>
                                                <BusypeopleReady>
                                                    {props.children}
                                                </BusypeopleReady>
                                            </HeaderProvider>
                                        </ThemeOf>
                                    </PublicSettingsProvider>
                                </APIProvider>
                            </AuthProvider>
                        </WSProvider>
                    </I18NProvider>
                </AsyncStorageProvider>
            </StorageProvider>
        </LoggerProvider>
    );
}

export { BusypeopleProvider, type IBusypeopleProviderProps };
