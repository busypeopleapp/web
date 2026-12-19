import React from 'react';

import { createDebounce } from '@busypeople/lib/async/debounce';
import type { AppHost } from '@busypeople/lib/domains/hosts';
import {
    getServiceErrorCode,
    isForbiddenError,
    isNotFoundError,
} from '@busypeople/lib/error/service.error';
import {
    createLoggedAxios,
    type HTTPAdapter,
} from '@busypeople/lib/http/logged-axios';
import { sentSignedIn } from '@busypeople/lib/http/workspace-gone';
import {
    parseWorkspaceState,
    type WorkspaceState,
} from '@busypeople/lib/workspaces/state';
import {
    WorkspacesApi,
    WorkspacesWorkspaceBySlugOutput,
} from '@busypeople/server/client/api';
import { Configuration as APIConfiguration } from '@busypeople/server/client/configuration';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useTransport from '@busypeople/ui/hooks/transport/use';
import WorkspaceContext, {
    Workspace,
    WorkspaceError,
    WorkspaceSignIn,
} from '@busypeople/ui/hooks/workspace/context';

import { Logger } from 'tslog';

interface IAPIProviderProps extends React.PropsWithChildren {
    /**
     * Base domain of application, workspaces being its subdomains.
     *
     * @defaultValue 'busypeople.app'
     */
    appDomain?: string;
    /**
     * What is open: a workspace, by its slug, or the instance's own pages
     * (no workspace). In a browser, `parseAppHost` reads it from the page's
     * address.
     */
    host: AppHost;
    /**
     * Base URL of the API server.
     *
     * @defaultValue 'https://api.busypeople.app'
     */
    serverURL?: string;
}

/** Shortest time between two lookups of the open workspace, in ms. */
const RECHECK_INTERVAL = 5000;

/**
 * Provides workspaceentification information and methods.
 */
export default function Provider({
    appDomain = 'busypeople.app',
    children,
    host,
    serverURL = 'https://api.busypeople.app',
}: React.PropsWithChildren<IAPIProviderProps>) {
    // Its own timers: another workspace's tree in the page has the same.
    const [debounce] = React.useState(createDebounce);
    const { getLogger } = useLogger();
    const { adapter } = useTransport();

    const [ready, setReady] = React.useState(false);
    const [workspace, setWorkspace] = React.useState<Workspace | undefined>(
        undefined,
    );
    const [signIn, setSignIn] = React.useState<WorkspaceSignIn | undefined>(
        undefined,
    );
    const [error, setError] = React.useState<WorkspaceError | undefined>(
        undefined,
    );
    // The open workspace's slug, and when it was last looked up again.
    const slugRef = React.useRef<null | string>(null);
    const lastRecheck = React.useRef(0);

    const { kind } = host;
    const slug = host.kind === 'workspace' ? host.slug : null;

    // On serverURL or host change, check it, then update workspace.
    React.useEffect(() => {
        const logger = getLogger('@busypeople/ui/hooks/workspace:useEffect');

        // The instance's own pages: no workspace.
        if (kind === 'admin') {
            logger.info('instance address, no workspace');
            setReady(true);
            return;
        }
        // The bare app domain serves no app (the entry point sends its
        // visitors away), and a foreign host is no workspace.
        if (slug === null) {
            logger.warn('host is not a workspace of the app domain', {
                appDomain,
                kind,
            });
            setError('not-found');
            return;
        }

        debounce(
            'checkWorkspace',
            async () => {
                const res = await checkWorkspace(
                    serverURL,
                    slug,
                    logger,
                    adapter,
                );

                if ('error' in res) {
                    logger.warn('workspace not resolved', {
                        error: res.error,
                        slug,
                    });
                    setError(res.error);
                    return;
                }
                logger.info('workspace resolved', {
                    id: res.workspace.id,
                    slug,
                });
                slugRef.current = slug;
                setReady(true);
                setWorkspace(res.workspace);
                setSignIn(res.workspace.sign_in);
            },
            100,
        );
    }, [adapter, appDomain, kind, serverURL, slug, getLogger, debounce]);

    const leave = React.useCallback(
        (reason: 'erased' | 'gone') => {
            getLogger('@busypeople/ui/hooks/workspace:leave').info(
                'workspace left',
                { reason, slug: slugRef.current },
            );
            slugRef.current = null;
            setReady(false);
            setWorkspace(undefined);
            // Erased stays: a refusal still on its way says nothing more.
            setError((current) => (current === 'erased' ? current : reason));
        },
        [getLogger],
    );

    const recheck = React.useCallback(
        (isMember?: () => Promise<unknown>) => {
            const slug = slugRef.current;
            const now = Date.now();
            if (!slug || now - lastRecheck.current < RECHECK_INTERVAL) return;
            lastRecheck.current = now;
            const logger = getLogger('@busypeople/ui/hooks/workspace:recheck');
            const gone = (reason: string) => {
                logger.info('workspace gone', { reason, slug });
                leave('gone');
            };
            void (async () => {
                // Only definite answers count: a network error keeps it.
                const res = await checkWorkspace(
                    serverURL,
                    slug,
                    logger,
                    adapter,
                );
                if ('error' in res) {
                    if (res.error === 'not-found') gone('not found');
                    return;
                }
                try {
                    await isMember?.();
                } catch (err) {
                    // Signed out meanwhile (logging out): the server refuses
                    // the probe as it would a non-member, which says nothing.
                    if (
                        (isForbiddenError(err) || isNotFoundError(err)) &&
                        sentSignedIn(err)
                    ) {
                        gone('not a member');
                    }
                }
            })();
        },
        [adapter, getLogger, leave, serverURL],
    );

    const refresh = React.useCallback(() => {
        const slug = slugRef.current;
        if (!slug) return;
        const logger = getLogger('@busypeople/ui/hooks/workspace:refresh');
        void checkWorkspace(serverURL, slug, logger, adapter).then((res) => {
            if ('workspace' in res) {
                // Only what may have changed meanwhile: the same object
                // otherwise, for nothing to load again.
                setWorkspace((current) =>
                    current?.id === res.workspace.id &&
                    current.state === res.workspace.state
                        ? current
                        : res.workspace,
                );
            } else if (res.error === 'not-found') {
                recheck();
            }
        });
    }, [adapter, getLogger, recheck, serverURL]);

    const setState = React.useCallback((state: WorkspaceState) => {
        setWorkspace((current) =>
            current && current.state !== state
                ? { ...current, state }
                : current,
        );
    }, []);

    return (
        <WorkspaceContext.Provider
            value={{
                appDomain,
                error,
                leave,
                ready,
                recheck,
                refresh,
                setState,
                signIn,
                state: parseWorkspaceState(workspace?.state),
                updateWorkspace: setWorkspace,
                workspace,
            }}
        >
            {children}
        </WorkspaceContext.Provider>
    );
}

async function checkWorkspace(
    serverURL: string,
    slug: string,
    logger: Logger<unknown>,
    adapter?: HTTPAdapter,
): Promise<
    { workspace: WorkspacesWorkspaceBySlugOutput } | { error: WorkspaceError }
> {
    logger.debug('checking workspace');
    const api = new WorkspacesApi(
        new APIConfiguration({
            basePath: serverURL.replace(/\/+$/, ''),
        }),
        undefined,
        createLoggedAxios(logger, adapter),
    );

    return api
        .workspacesBySlugSlugGet(slug)
        .then((res) => ({ workspace: res.data }))
        .catch((error) => {
            logger.debug('failed to get workspace', {
                type: getServiceErrorCode(error),
            });
            return {
                error: isNotFoundError(error)
                    ? ('not-found' as const)
                    : ('unavailable' as const),
            };
        });
}
