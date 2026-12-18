import * as React from 'react';

import { connectionIdOf, safeReturn } from '@busypeople/lib/auth/sign-in';
import type { AuthProviderLinkPostProviderEnum } from '@busypeople/server/client/api';
import useAPI from '@busypeople/ui/hooks/api/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';

/** Why a signed-in user goes to a provider. */
export type ProviderIntent = 'link' | 'reauth';

/**
 * Sends a signed-in user to a social provider of the workspace, or to one
 * of its own identity providers (`oidc:` or `saml:` and its id), at
 * `POST /auth/sso/{connection}/link` for both kinds: to link it
 * to their account (`link`, which needs a recent sign-in: run it through
 * `useRecentAuth`), or to confirm it is them with one already linked
 * (`reauth`). The server's one-time start URL (valid two minutes) is
 * opened at once, a top-level navigation; the provider's answer comes back
 * to `/auth/callback`, then to `returnTo`.
 *
 * `start` throws what the server answers (`RecentAuthRequired`, `Forbidden`
 * when the workspace does not offer the provider, or its identity provider
 * cannot sign in...).
 */
export default function useProviderStart() {
    const { auth } = useAPI();
    const { workspace } = useWorkspace();
    const workspaceId = workspace?.id;

    const start = React.useCallback(
        async (
            provider: string,
            intent: ProviderIntent,
            returnTo: string,
        ): Promise<void> => {
            if (!workspaceId) {
                throw new Error('a provider is started in a workspace');
            }
            const input = { intent, return: safeReturn(returnTo) };
            const connection = connectionIdOf(provider);
            const res = connection
                ? await auth.authSsoConnectionLinkPost(
                      workspaceId,
                      connection,
                      input,
                  )
                : await auth.authProviderLinkPost(
                      workspaceId,
                      provider as AuthProviderLinkPostProviderEnum,
                      input,
                  );
            window.location.assign(res.data.start_url);
        },
        [auth, workspaceId],
    );

    return { available: !!workspaceId, start };
}
