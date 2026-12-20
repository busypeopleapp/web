import { useSearchParams } from 'react-router';

import { isAppURL } from '@busypeople/app/open-in-app/app-links';
import { rememberApp } from '@busypeople/app/open-in-app/browser';
import usePlatform from '@busypeople/app/platform/use';
import { AppAuthorize } from '@busypeople/ui/components/app-authorize';

/**
 * Where a desktop, mobile or command line app sends the user to sign in,
 * in their browser
 * (`/app/authorize?code_challenge=…&code_challenge_method=S256&redirect_uri=…&state=…`),
 * outside the workspace's chrome: in a workspace, or on the admin host for
 * instance admins. Signed out, the login form shows on this URL, with
 * every sign-in method, and the page follows. Out of band
 * (`redirect_uri=urn:ietf:wg:oauth:2.0:oob`), the page shows the code for
 * the user to type in the app.
 */
const AppAuthorizePage = () => {
    const [params] = useSearchParams();
    const { appDomain, openExternal } = usePlatform();
    // Handed to the desktop or mobile app (`busypeople://`): it is
    // installed on this device, which every workspace's page then knows.
    const navigate = (url: string) => {
        if (isAppURL(url)) rememberApp(appDomain);
        openExternal(url);
    };
    return (
        <AppAuthorize
            navigate={navigate}
            request={{
                challenge: params.get('code_challenge'),
                intent: params.get('intent'),
                method: params.get('code_challenge_method'),
                redirect: params.get('redirect_uri'),
                state: params.get('state'),
            }}
        />
    );
};

export default AppAuthorizePage;
