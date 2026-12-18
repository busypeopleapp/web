import { getServiceError } from '@busypeople/lib/error/service.error';
import useE2EE from '@busypeople/ui/hooks/e2ee/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useWorkspaceSettings from '@busypeople/ui/hooks/workspace-settings/use';

/**
 * Whether this browser can start a private chat (every direct chat and
 * group, and private channels):
 * - `ready`: yes;
 * - `disabled`: the workspace turned private chats off;
 * - `setup`: encryption isn't set up on this browser (its first device
 *   makes the chat's group);
 * - `loading`: not known yet.
 */
export type PrivateAccess = 'disabled' | 'loading' | 'ready' | 'setup';

export function usePrivateAccess(): PrivateAccess {
    const { chats: settings } = useWorkspaceSettings();
    const { status } = useE2EE();
    if (!settings.privateEnabled) return 'disabled';
    if (status === 'loading') return 'loading';
    return status === 'ready' ? 'ready' : 'setup';
}

/**
 * Why creating a private chat failed, when it's about private chats: the
 * workspace turned them off (403), or the user has no encryption identity
 * (409 without a field error, a used name being one).
 */
export function privateFailure(err: unknown): 'disabled' | 'setup' | null {
    const status = (err as { response?: { status?: number } } | null)?.response
        ?.status;
    if (status === 403) return 'disabled';
    if (status === 409 && !getServiceError(err)?.fields) return 'setup';
    return null;
}

/** Says why a private chat couldn't be started (see `privateFailure`). */
export function usePrivateMessage(): (reason: 'disabled' | 'setup') => string {
    const { __ } = useI18N();
    return (reason) =>
        reason === 'disabled'
            ? __(
                  'This workspace turned off direct messages and groups (they are end-to-end encrypted).',
              )
            : __(
                  'Set up end-to-end encryption on this device first, in Settings, then Encryption.',
              );
}
