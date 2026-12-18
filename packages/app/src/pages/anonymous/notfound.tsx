import { Link } from 'react-router';

import {
    Card,
    CardContent,
    CardDescription,
    CardFooter,
    CardHeader,
    CardTitle,
} from '@busypeople/ui/components/card';
import useAuth from '@busypeople/ui/hooks/auth/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

const NotFound = () => {
    const { __ } = useI18N();
    const { session } = useAuth();
    const loggedIn = Boolean(session);

    return (
        <Card className={cn('max-w-xl', 'w-full')}>
            <CardHeader>
                <CardTitle>{__('Page not found')}</CardTitle>
                <CardDescription>
                    {__('The page you are looking for does not exist.')}
                </CardDescription>
            </CardHeader>
            <CardContent className={cn('text-sm', 'text-muted-foreground')}>
                <p>
                    {__(
                        'It may have been moved or the link you followed is incorrect.',
                    )}
                </p>
            </CardContent>
            <CardFooter>
                <Link
                    className={cn(
                        'hover:underline',
                        'text-muted-foreground',
                        'text-sm',
                    )}
                    to={loggedIn ? '/' : '/login'}
                >
                    {loggedIn ? __('Back to home') : __('Back to sign-in page')}
                </Link>
            </CardFooter>
        </Card>
    );
};

export default NotFound;
