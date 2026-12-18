import type { WorkRestriction } from '@busypeople/lib/work-hours/schedule';
import type { WorkspacesWorkHoursOutput } from '@busypeople/server/client/api';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '@busypeople/ui/components/alert-dialog';
import useTimeZone from '@busypeople/ui/hooks/auth/use-time-zone';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';
import { formatChange, weekSchedule } from '@busypeople/ui/lib/work-hours';

import type { DateTime } from 'luxon';

interface IOutsideWorkHoursDialogProps {
    /** The working hours to list. */
    hours: WorkspacesWorkHoursOutput;
    /** When working hours start again (null: unknown, or never). */
    nextChange: DateTime | null;
    onOpenChange: (open: boolean) => void;
    open: boolean;
    /** What was refused, when known. */
    restriction: WorkRestriction | null;
}

/**
 * Explains a request the server refused outside working hours: what the
 * workspace restricts, when it opens again and its working hours.
 */
export function OutsideWorkHoursDialog({
    hours,
    nextChange,
    onOpenChange,
    open,
    restriction,
}: IOutsideWorkHoursDialogProps) {
    const { __p, locale } = useI18N();
    const luxonCode = locale.luxonCode;
    const zone = useTimeZone();

    const explanation = (() => {
        switch (restriction) {
            case 'calendar':
                return __p(
                    'work-hours',
                    'Your workspace only accepts events within its working hours. Move the event inside one working range of its day, or make it an all-day event.',
                );
            case 'calls':
                return __p(
                    'work-hours',
                    'Your workspace only allows starting or joining calls during its working hours.',
                );
            case 'chat':
                return __p(
                    'work-hours',
                    'Your workspace only allows writing in chats during its working hours. You can still read them.',
                );
            default:
                return __p(
                    'work-hours',
                    'Your workspace only allows this action during its working hours.',
                );
        }
    })();

    // An event is refused for its own times, not the current time.
    const reopening =
        restriction !== 'calendar' && nextChange
            ? __p(
                  'work-hours',
                  'Working hours start again %s.',
                  formatChange(nextChange, hours.time_zone, luxonCode, zone),
              )
            : null;

    return (
        <AlertDialog open={open} onOpenChange={onOpenChange}>
            <AlertDialogContent data-slot="outside-work-hours-dialog">
                <AlertDialogHeader>
                    <AlertDialogTitle>
                        {__p('work-hours', 'Outside working hours')}
                    </AlertDialogTitle>
                    <AlertDialogDescription>
                        {explanation}
                    </AlertDialogDescription>
                    {reopening && (
                        <AlertDialogDescription>
                            {reopening}
                        </AlertDialogDescription>
                    )}
                </AlertDialogHeader>
                <div className={cn('flex', 'flex-col', 'gap-2', 'text-sm')}>
                    <p className={cn('font-medium')}>
                        {__p(
                            'work-hours',
                            'Working hours (%s)',
                            hours.time_zone,
                        )}
                    </p>
                    <dl
                        className={cn(
                            'gap-x-4',
                            'gap-y-1',
                            'grid',
                            'grid-cols-[auto_1fr]',
                        )}
                    >
                        {weekSchedule(hours, luxonCode).map(
                            ({ day, ranges }) => (
                                <div className={cn('contents')} key={day}>
                                    <dt className={cn('capitalize')}>{day}</dt>
                                    <dd className={cn('text-muted-foreground')}>
                                        {ranges.length > 0
                                            ? ranges.join(', ')
                                            : __p('work-hours', 'Not worked')}
                                    </dd>
                                </div>
                            ),
                        )}
                    </dl>
                </div>
                <AlertDialogFooter>
                    <AlertDialogAction>
                        {__p('work-hours', 'Understood')}
                    </AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    );
}
