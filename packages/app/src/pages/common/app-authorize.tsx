import { useSearchParams } from 'react-router';

import usePlatform from '@busypeople/app/platform/use';
import { AppAuthorize } from '@busypeople/ui/components/app-authorize';

/**
 * Where the desktop or mobile app sends the user to sign in, in their browser
 * (`/app/authorize?code_challenge=…&code_challenge_method=S256&redirect_uri=…&state=…`),
 * outside the workspace's chrome. Signed out, the login form shows on this
 * URL, with every sign-in method of the workspace, and the page follows.
 */
const AppAuthorizePage = () => {
    const [params] = useSearchParams();
    const { openExternal } = usePlatform();
    return (
        <AppAuthorize
            navigate={openExternal}
            request={{
                challenge: params.get('code_challenge'),
                method: params.get('code_challenge_method'),
                redirect: params.get('redirect_uri'),
                state: params.get('state'),
            }}
        />
    );
};

export default AppAuthorizePage;
