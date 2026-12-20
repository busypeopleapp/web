import { ROOT_REDIRECT_SETTING } from '@busypeople/app/pages/common/instance-urls';
import { rootRedirectTarget } from '@busypeople/lib/domains/hosts';
import { createLoggedAxios } from '@busypeople/lib/http/logged-axios';
import { getLogger } from '@busypeople/lib/logger/get';
import { SettingsApi } from '@busypeople/server/client/api';
import { Configuration as APIConfiguration } from '@busypeople/server/client/configuration';
import { webConfig } from '@busypeople/web/config';
import { webPlatform } from '@busypeople/web/web-platform';

import type { Logger } from 'tslog';

/**
 * Whether the page is on the bare app domain, which no longer serves the
 * app: the instance's pages are on `admin.<app domain>`, the workspaces on
 * their own subdomains. Only the key vault (`/e2ee-vault.html`, its own
 * entry point) stays there.
 */
export function onBareDomain(): boolean {
    return webPlatform().host.kind === 'bare';
}

/**
 * Sends the visitor of the bare app domain to the instance's root redirect
 * (`common.root_redirect`), replacing this page in the history. When that
 * setting can't be read, or names the bare app domain itself (a loop), to
 * the instance's pages instead, on the same path.
 */
export async function leaveBareDomain(appLogger: Logger<unknown>) {
    const logger = getLogger('@busypeople/web/bare-domain', appLogger);
    const { apiURL, appDomain } = webConfig();
    let target: null | string = null;
    try {
        const api = new SettingsApi(
            new APIConfiguration({ basePath: apiURL.replace(/\/+$/, '') }),
            undefined,
            createLoggedAxios(logger),
        );
        const { data } = await api.settingsPublicGet();
        const value = data.list.find(
            (s) => s.key === ROOT_REDIRECT_SETTING,
        )?.value;
        target = rootRedirectTarget(value, appDomain);
        if (!target) {
            logger.warn('root redirect unusable here', { value });
        }
    } catch (err) {
        logger.warn('public settings unavailable', {
            message: err instanceof Error ? err.message : String(err),
        });
    }
    const { hash, pathname, search } = window.location;
    target ??= webPlatform().instanceURL(`${pathname}${search}${hash}`);
    logger.info('leaving the bare app domain', { target });
    window.location.replace(target);
}
