import * as React from 'react';

import {
    type Scope,
    ScopeDialog,
} from '@busypeople/app/pages/workspace/calendar/event-dialog';
import { describeError } from '@busypeople/lib/error/describe';
import { getServiceError } from '@busypeople/lib/error/service.error';
import type { CalendarsOccurrenceOutput as Occurrence } from '@busypeople/server/client/api';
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
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

/**
 * Deletes an event from outside its dialog (a menu, a popover): asks
 * first, which events of a series it reaches for a repeating one. Render
 * `dialogs` once.
 */
export function useDeleteEvent(onDeleted: () => void) {
    const { __ } = useI18N();
    const { calendars: api } = useAPI();
    const { workspace } = useWorkspace();
    const { getLogger } = useLogger();
    const [asking, setAsking] = React.useState<{
        o: Occurrence;
        title: string;
    } | null>(null);
    const [error, setError] = React.useState<null | string>(null);
    const workspaceId = workspace?.id ?? '';

    const remove = (o: Occurrence, scope?: Scope) => {
        setAsking(null);
        const request = o.series
            ? api.calendarsEventsIdDelete(
                  workspaceId,
                  o.series,
                  scope,
                  scope === 'all' ? undefined : (o.recurrence_id ?? undefined),
              )
            : api.calendarsEventsIdDelete(workspaceId, o.event);
        request.then(onDeleted).catch((err: unknown) => {
            getLogger('@busypeople/app/pages/workspace/calendar:delete').debug(
                'could not delete an event',
                describeError(err),
            );
            setError(
                getServiceError(err)?.message ??
                    __('The event could not be deleted.'),
            );
        });
    };

    const dialogs = (
        <>
            <ScopeDialog
                deleting
                open={!!asking?.o.series}
                resets={false}
                onChoose={(scope) => asking && remove(asking.o, scope)}
                onOpenChange={(open) => !open && setAsking(null)}
            />
            <AlertDialog
                open={!!asking && !asking.o.series}
                onOpenChange={(open) => !open && setAsking(null)}
            >
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>
                            {__('Delete “%s”?', asking?.title ?? '')}
                        </AlertDialogTitle>
                        <AlertDialogDescription>
                            {__('The event is deleted for everyone.')}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>{__('Cancel')}</AlertDialogCancel>
                        <AlertDialogAction
                            className={cn('bg-destructive', 'text-white')}
                            onClick={() => asking && remove(asking.o)}
                        >
                            {__('Delete')}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
            <AlertDialog
                open={!!error}
                onOpenChange={(open) => !open && setError(null)}
            >
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>
                            {__('The event could not be deleted.')}
                        </AlertDialogTitle>
                        <AlertDialogDescription>{error}</AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogAction>{__('OK')}</AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </>
    );

    return {
        ask: (o: Occurrence, title: string) => setAsking({ o, title }),
        dialogs,
    };
}
