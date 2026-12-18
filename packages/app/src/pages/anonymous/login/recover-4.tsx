import { Link } from 'react-router';

import {
    Card,
    CardContent,
    CardDescription,
    CardFooter,
    CardHeader,
    CardTitle,
} from '@busypeople/ui/components/card';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

const Recover4 = () => {
    const { __ } = useI18N();

    return (
        <Card className={cn('max-w-xl', 'w-full')}>
            <CardHeader>
                <CardTitle>{__('Password updated')}</CardTitle>
                <CardDescription>
                    {__('Your password has been successfully reset.')}
                </CardDescription>
            </CardHeader>
            <CardContent
                className={cn(
                    'flex',
                    'flex-col',
                    'gap-4',
                    'text-muted-foreground',
                    'text-sm',
                )}
            >
                <p>{__('You can now sign in with your new password.')}</p>
            </CardContent>
            <CardFooter>
                <Link
                    className={cn(
                        'hover:underline',
                        'text-muted-foreground',
                        'text-sm',
                    )}
                    to="/login"
                >
                    {__('Back to sign-in page')}
                </Link>
            </CardFooter>
        </Card>
    );
};

export default Recover4;
