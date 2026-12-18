import { isForbiddenError } from '@busypeople/lib/error/service.error';

import { AxiosHeaders, type RawAxiosHeaders } from 'axios';

/** The header naming the workspace a request is made in. */
export const WORKSPACE_HEADER = 'x-busypeople-workspace';

/**
 * Request options leaving the workspace header out: for account-wide
 * routes (the user's exports), which work in a locked workspace too and
 * must not be taken for the workspace's.
 */
export const WITHOUT_WORKSPACE = {
    headers: { [WORKSPACE_HEADER]: null },
} as const;

/**
 * Whether a failed request was sent signed in (with a token). A refusal of
 * one sent without says nothing about the user's workspaces: the server
 * refuses every anonymous workspace request with a plain `403`, as after
 * logging out.
 *
 * @param error - What axios rejected with.
 */
export function sentSignedIn(error: unknown): boolean {
    const { config } = (error ?? {}) as {
        config?: { headers?: AxiosHeaders | RawAxiosHeaders };
    };
    if (!config?.headers) return false;
    // Header names in any case.
    return !!AxiosHeaders.from(config.headers).get('authorization');
}

/**
 * Whether a request made signed in, in a workspace (its header set), was
 * refused in a way the workspace itself going away would explain: `404`
 * (deleted) or a plain `403` (the user removed from it). Either may also
 * be about only what was asked for: a hint to look again, not a verdict.
 *
 * @param error - What axios rejected with.
 */
export function hintsWorkspaceGone(error: unknown): boolean {
    const { config, response } = (error ?? {}) as {
        config?: { headers?: AxiosHeaders | RawAxiosHeaders };
        response?: { status?: number };
    };
    const refused =
        response?.status === 404 ||
        (response?.status === 403 && isForbiddenError(error));
    if (!refused || !config?.headers || !sentSignedIn(error)) return false;
    // Header names in any case.
    return !!AxiosHeaders.from(config.headers).get(WORKSPACE_HEADER);
}
