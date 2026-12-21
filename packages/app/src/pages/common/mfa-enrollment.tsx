import useSecurityInBrowser from '@busypeople/app/platform/use-security-in-browser';
import { Button } from '@busypeople/ui/components/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardFooter,
    CardHeader,
    CardTitle,
} from '@busypeople/ui/components/card';
import { SecondFactors } from '@busypeople/ui/components/second-factors';
import useAuth from '@busypeople/ui/hooks/auth/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

/**
 * A session that must add a second factor before anything else (the
 * workspace, or the instance for its admins, requires one): the choices to
 * add one. Once added (and its recovery codes seen), the session is read
 * again and the app opens.
 */
const MfaEnrollmentPage = () => {
    const { __ } = useI18N();
    const { logout, reload } = useAuth();
    const inBrowser = useSecurityInBrowser();
    return (
        <Card className={cn('max-w-xl', 'w-full')}>
            <CardHeader>
                <CardTitle>{__('Add a second factor')}</CardTitle>
                <CardDescription>
                    {__(
                        'A second factor is required here: add an authenticator app or a security key to continue. Each time you sign in, it confirms it is you.',
                    )}
                </CardDescription>
            </CardHeader>
            <CardContent>
                <SecondFactors
                    enrollmentOnly
                    openInBrowser={inBrowser}
                    onEnrolled={() => void reload()}
                />
            </CardContent>
            <CardFooter>
                <Button type="button" variant="ghost" onClick={() => logout()}>
                    {__('Sign out')}
                </Button>
            </CardFooter>
        </Card>
    );
};

export default MfaEnrollmentPage;
