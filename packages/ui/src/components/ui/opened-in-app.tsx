import BPLogo from '@busypeople/ui/components/bp-logo';
import { Button } from '@busypeople/ui/components/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@busypeople/ui/components/card';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

interface IOpenedInAppProps {
    /** Back to the page, in the browser. */
    onContinue: () => void;
    /** Forgets that the app is installed: never offered again. */
    onForget: () => void;
}

/**
 * Shown once a page was handed to the BusyPeople app: the page stays
 * reachable here (the app may have been uninstalled, and nothing
 * happened).
 */
function OpenedInApp({ onContinue, onForget }: IOpenedInAppProps) {
    const { __ } = useI18N();
    return (
        <div
            className={cn(
                'bg-background',
                'fixed',
                'flex',
                'inset-0',
                'items-center',
                'justify-center',
                'p-4',
                'z-50',
            )}
            data-slot="opened-in-app"
        >
            <Card className={cn('max-w-md', 'w-full')}>
                <CardHeader
                    className={cn(
                        'flex',
                        'flex-col',
                        'items-center',
                        'text-center',
                    )}
                >
                    <BPLogo className={cn('size-12')} />
                    <CardTitle>{__('Opened in the BusyPeople app')}</CardTitle>
                    <CardDescription>
                        {__(
                            'Nothing happened? The app may not be installed on this device any more.',
                        )}
                    </CardDescription>
                </CardHeader>
                <CardContent
                    className={cn('flex', 'flex-col', 'gap-2', 'items-stretch')}
                >
                    <Button onClick={onContinue}>
                        {__('Continue in the browser')}
                    </Button>
                    <Button variant="ghost" onClick={onForget}>
                        {__('Don’t offer this again')}
                    </Button>
                </CardContent>
            </Card>
        </div>
    );
}

export { type IOpenedInAppProps, OpenedInApp };
