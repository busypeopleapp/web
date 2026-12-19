import { AppAuthorized } from '@busypeople/ui/components/app-authorized';

/**
 * Where the desktop app's loopback server sends the browser once it has
 * its code, signed in or not: a page of the workspace that tells the user
 * they can go back to the app.
 */
const AppAuthorizedPage = () => <AppAuthorized />;

export default AppAuthorizedPage;
