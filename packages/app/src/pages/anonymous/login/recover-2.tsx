import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@busypeople/ui/components/card';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

const Recover2 = () => {
    const { __ } = useI18N();

    return (
        <Card className={cn('max-w-xl', 'w-full')}>
            <CardHeader>
                <CardTitle>{__('I lost my credentials')}</CardTitle>
                <CardDescription>{__('Recovery email sent')}</CardDescription>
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
                <p>
                    {__(
                        'If an account exists with the email address you provided, a recovery email has been sent.',
                    )}
                </p>
                <p>{__('Please check your inbox and spam folder.')}</p>
                <p>{__('You can now close this window.')}</p>
            </CardContent>
        </Card>
    );
};

export default Recover2;
