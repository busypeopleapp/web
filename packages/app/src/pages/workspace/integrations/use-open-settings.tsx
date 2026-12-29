import { useCallback } from 'react';

import usePlatform from '@busypeople/app/platform/use';
import { describeError } from '@busypeople/lib/error/describe';
import {
    getServiceError,
    getServiceErrorCode,
    isConflictError,
} from '@busypeople/lib/error/service.error';
import { ResterrorsErrorTypeEnum } from '@busypeople/server/client/api';
import useAPI from '@busypeople/ui/hooks/api/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';

import { toast } from 'sonner';

/**
 * Opens an integration's own settings, on its site, in a new tab: made at
 * once (call it in the click, so popup blockers let it), sent there once
 * the server answers. The address signs the admin in there, once: asked
 * for on each click, never kept, logged or shown.
 *
 * Never rejects: it says itself why they can't be opened. `onRefused`:
 * they no longer can (nothing to open, integrations off).
 */
export function useOpenIntegrationSettings(): (
    integration: string,
    onRefused?: () => void,
) => Promise<void> {
    const { __ } = useI18N();
    const { integrations: api } = useAPI();
    const { workspace } = useWorkspace();
    const { kind, openExternal } = usePlatform();
    const { getLogger } = useLogger();
    const workspaceId = workspace?.id ?? '';

    return useCallback(
        async (integration, onRefused) => {
            // The desktop app opens it in the user's browser.
            const tab = kind === 'web' ? window.open('', '_blank') : null;
            if (kind === 'web' && !tab) {
                toast.error(
                    __(
                        'The new tab was blocked: allow pop-ups for BusyPeople.',
                    ),
                );
                return;
            }
            try {
                const res = await api.integrationsIdSettingsPost(
                    workspaceId,
                    integration,
                );
                const url = res.data.settings_redirect;
                if (tab) {
                    // Its site can't reach back to this page.
                    tab.opener = null;
                    tab.location.replace(url);
                } else {
                    openExternal(url);
                }
            } catch (err) {
                tab?.close();
                getLogger(
                    '@busypeople/app/pages/workspace/integrations/use-open-settings',
                ).debug('failed to open the settings', {
                    integration,
                    ...describeError(err),
                });
                toast.error(
                    getServiceError(err)?.message ??
                        __('The settings couldn’t be opened.'),
                );
                if (
                    isConflictError(err) ||
                    getServiceErrorCode(err) ===
                        ResterrorsErrorTypeEnum.IntegrationsOff
                ) {
                    onRefused?.();
                }
            }
        },
        [__, api, getLogger, kind, openExternal, workspaceId],
    );
}
