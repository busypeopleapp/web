import type { SyncOff } from '@busypeople/app/pages/workspace/calendar/use-calendar-sync';
import {
    Alert,
    AlertDescription,
    AlertTitle,
} from '@busypeople/ui/components/alert';
import { InstanceContact } from '@busypeople/ui/components/instance-contact';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

import { CalendarOff } from 'lucide-react';

/**
 * Says why no link or app password can be made: the workspace's plan
 * leaves external calendar sync out (with how to reach the instance
 * administrators, for admins), or its admins turned it off. Existing ones
 * are paused, kept until it is back.
 */
export function SyncOffNote({
    existing,
    off,
}: {
    /** Some were made before: they are paused. */
    existing: boolean;
    off: SyncOff;
}) {
    const { __ } = useI18N();
    return (
        <div
            className={cn('flex', 'flex-col', 'gap-3')}
            data-reason={off}
            data-slot="calendar-sync-off"
        >
            <Alert>
                <CalendarOff aria-hidden />
                <AlertTitle>{__('External calendar sync')}</AlertTitle>
                <AlertDescription>
                    <p>
                        {off === 'plan'
                            ? __(
                                  'This workspace’s plan doesn’t include syncing calendars with calendar apps. Ask your instance administrators to upgrade it.',
                              )
                            : __(
                                  'This workspace’s admins turned off syncing calendars with calendar apps.',
                              )}
                    </p>
                    {existing && (
                        <p>
                            {__(
                                'The ones made before are paused: calendar apps can’t read them until sync is back. You can still revoke them.',
                            )}
                        </p>
                    )}
                </AlertDescription>
            </Alert>
            {off === 'plan' && <InstanceContact />}
        </div>
    );
}
