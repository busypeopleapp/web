import { useCallback } from 'react';

import usePlatform from '@busypeople/app/platform/use';
import useTransport from '@busypeople/ui/hooks/transport/use';

/**
 * Opens the workspace's Security page in the system browser, where
 * security keys, passkeys and accounts at providers can be added: given
 * only when the page isn't on the workspace's address
 * (`ITransport.authInBrowser`, the desktop app); undefined otherwise.
 */
export default function useSecurityInBrowser(): (() => void) | undefined {
    const { authInBrowser } = useTransport();
    const { openExternal, pageURL } = usePlatform();
    const open = useCallback(
        () => openExternal(pageURL('/preferences/security')),
        [openExternal, pageURL],
    );
    return authInBrowser ? open : undefined;
}
