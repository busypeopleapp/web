import usePlatform from '@busypeople/app/platform/use';
import { rootRedirectTarget } from '@busypeople/lib/domains/hosts';
import usePublicSettings from '@busypeople/ui/hooks/public-settings/use';

/** The public setting naming where the bare app domain sends visitors. */
export const ROOT_REDIRECT_SETTING = 'common.root_redirect';

/**
 * Where to send someone who has nowhere else to go in the app: the
 * instance's root redirect (`common.root_redirect`), or its own pages
 * while that setting is unknown or would lead back to the bare app domain.
 */
export function useRootRedirectURL(): string {
    const { get } = usePublicSettings();
    const { appDomain, instanceURL } = usePlatform();
    return (
        rootRedirectTarget(get(ROOT_REDIRECT_SETTING), appDomain) ??
        instanceURL()
    );
}
