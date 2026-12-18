import * as React from 'react';

import { describeError } from '@busypeople/lib/error/describe';
import { getServiceError } from '@busypeople/lib/error/service.error';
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
import useAPI from '@busypeople/ui/hooks/api/use';
import useCalendars from '@busypeople/ui/hooks/calendars/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

/** A calendar to unsubscribe from, with the name to say. */
interface IUnsubscribing {
    /** The user has a calendar app link for it, which keeps working. */
    feed: boolean;
    id: string;
    name: string;
}

/**
 * Subscribing to a shared calendar (or another member's), and unsubscribing
 * after a confirmation, which says when its calendar app link keeps
 * working. Either refreshes the user's calendars. Render `dialog` once.
 */
export function useSubscription(
    options: {
        onChanged?: () => void;
        /** Shows a failure (else kept in `error`). */
        onError?: (message: string) => void;
    } = {},
) {
    const { __ } = useI18N();
    const { calendars: api } = useAPI();
    const { refresh } = useCalendars();
    const { workspace } = useWorkspace();
    const { getLogger } = useLogger();
    const [unsubscribing, setUnsubscribing] =
        React.useState<IUnsubscribing | null>(null);
    const [error, setError] = React.useState<null | string>(null);
    const workspaceId = workspace?.id ?? '';
    const { onChanged, onError } = options;

    const failed = (what: string, fallback: string) => (err: unknown) => {
        getLogger(
            '@busypeople/app/pages/workspace/calendar:subscription',
        ).debug(what, describeError(err));
        const message = getServiceError(err)?.message ?? fallback;
        if (onError) onError(message);
        else setError(message);
    };
    const changed = () => {
        refresh();
        onChanged?.();
    };

    const subscribe = (id: string) => {
        setError(null);
        return api
            .calendarsIdSubscriptionPut(workspaceId, id)
            .then(changed)
            .catch(
                failed(
                    'could not subscribe to a calendar',
                    __('The calendar could not be subscribed to.'),
                ),
            );
    };

    // Asks first; the link is looked up to say whether it keeps working.
    const unsubscribe = (calendar: { id: string; name: string }) => {
        setError(null);
        api.calendarsIdFeedGet(workspaceId, calendar.id)
            .then(() => true)
            .catch(() => false)
            .then((feed) => setUnsubscribing({ ...calendar, feed }));
    };

    const confirm = () => {
        if (!unsubscribing) return;
        api.calendarsIdSubscriptionDelete(workspaceId, unsubscribing.id)
            .then(changed)
            .catch(
                failed(
                    'could not unsubscribe from a calendar',
                    __('The calendar could not be unsubscribed from.'),
                ),
            );
    };

    const dialog = (
        <AlertDialog
            open={!!unsubscribing}
            onOpenChange={(o) => !o && setUnsubscribing(null)}
        >
            <AlertDialogContent>
                <AlertDialogHeader>
                    <AlertDialogTitle>
                        {__(
                            'Unsubscribe from “%s”?',
                            unsubscribing?.name ?? '',
                        )}
                    </AlertDialogTitle>
                    <AlertDialogDescription>
                        {__(
                            'It leaves your list and your calendar apps, with your colour for it.',
                        )}
                    </AlertDialogDescription>
                    {unsubscribing?.feed && (
                        <AlertDialogDescription>
                            {__(
                                'Your calendar app link still works; revoke it to stop it.',
                            )}
                        </AlertDialogDescription>
                    )}
                </AlertDialogHeader>
                <AlertDialogFooter>
                    <AlertDialogCancel>{__('Cancel')}</AlertDialogCancel>
                    <AlertDialogAction
                        className={cn('bg-destructive', 'text-white')}
                        onClick={confirm}
                    >
                        {__('Unsubscribe')}
                    </AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    );

    return { dialog, error, subscribe, unsubscribe };
}
