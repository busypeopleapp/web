import BPLogo from '@busypeople/ui/components/bp-logo';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@busypeople/ui/components/card';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

/**
 * Where a desktop or command line app sends the browser once it has its
 * sign-in code (`/app/authorized`): its loopback server answers with a
 * redirect here instead of a page of its own, so the user ends on a page
 * of the workspace (or of the admin host) and knows they can go back to
 * the app.
 */
function AppAuthorized() {
    const { __ } = useI18N();

    return (
        <Card className={cn('max-w-md', 'w-full')} data-slot="app-authorized">
            <CardHeader
                className={cn(
                    'flex',
                    'flex-col',
                    'items-center',
                    'text-center',
                )}
            >
                <BPLogo className={cn('size-12')} />
                <CardTitle>{__('You’re signed in to the app')}</CardTitle>
                <CardDescription>
                    {__('Go back to the app or the terminal to continue.')}
                </CardDescription>
            </CardHeader>
            <CardContent
                className={cn(
                    'text-center',
                    'text-muted-foreground',
                    'text-sm',
                )}
            >
                {__('You can now close this window.')}
            </CardContent>
        </Card>
    );
}

export { AppAuthorized };
