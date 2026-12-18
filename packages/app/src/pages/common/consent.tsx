import { useSearchParams } from 'react-router';

import { useIsWorkspaceAdmin } from '@busypeople/app/layouts/use-workspace-admin';
import { MCPSettingLink } from '@busypeople/app/pages/common/mcp-setting-link';
import usePlatform from '@busypeople/app/platform/use';
import { OAuthConsent } from '@busypeople/ui/components/oauth-consent';

/**
 * Where an AI app (MCP client) sends the user to approve it
 * (`/consent?request=<id>`), outside the workspace's chrome: no unlocking
 * of encryption, which MCP never reads. Signed out, the login form shows
 * on this URL and the page follows.
 */
const ConsentPage = () => {
    const [params] = useSearchParams();
    const { openExternal } = usePlatform();
    const admin = useIsWorkspaceAdmin({ instanceAdmins: false });
    return (
        <OAuthConsent
            admin={admin}
            navigate={openExternal}
            requestId={params.get('request')}
            settingsLink={<MCPSettingLink />}
        />
    );
};

export default ConsentPage;
