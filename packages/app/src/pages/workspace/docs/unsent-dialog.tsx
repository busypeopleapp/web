import { useCallback, useEffect } from 'react';
import { useBlocker } from 'react-router';

import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '@busypeople/ui/components/alert-dialog';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

/**
 * Asks before going elsewhere in the app while changes to a page aren't
 * sent (the connection lost): they go with the page. Sent while it asks,
 * nothing is left to lose: it goes on.
 */
export function UnsentDialog({ unsent }: { unsent: boolean }) {
    const { __ } = useI18N();
    const blocker = useBlocker(
        useCallback(
            ({ currentLocation, nextLocation }) =>
                unsent && currentLocation.pathname !== nextLocation.pathname,
            [unsent],
        ),
    );

    useEffect(() => {
        if (!unsent && blocker.state === 'blocked') blocker.proceed();
    }, [blocker, unsent]);

    return (
        <AlertDialog
            open={blocker.state === 'blocked'}
            onOpenChange={(open) => {
                if (!open && blocker.state === 'blocked') blocker.reset();
            }}
        >
            <AlertDialogContent>
                <AlertDialogHeader>
                    <AlertDialogTitle>
                        {__('Leave before your changes are sent?')}
                    </AlertDialogTitle>
                    <AlertDialogDescription>
                        {__(
                            'Some of your changes to this page are not sent yet. They will be once the connection is back. If you leave now, they can be lost.',
                        )}
                    </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                    <AlertDialogCancel>{__('Stay on page')}</AlertDialogCancel>
                    <AlertDialogAction
                        className={cn(
                            'bg-destructive',
                            'hover:bg-destructive/90',
                            'text-white',
                        )}
                        onClick={(event) => {
                            // Closed by going on: not as "Stay on page" is.
                            event.preventDefault();
                            if (blocker.state === 'blocked') blocker.proceed();
                        }}
                    >
                        {__('Leave')}
                    </AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    );
}
