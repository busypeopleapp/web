import useI18N from '@busypeople/ui/hooks/i18n/use';
import useWorkHours from '@busypeople/ui/hooks/work-hours/use';
import useReopening from '@busypeople/ui/hooks/work-hours/use-reopening';

/**
 * Why calls can't be started or joined right now (working hours), to
 * disable their buttons with it; undefined when they can. A call the user is
 * in already is not affected.
 */
export default function useCallsClosed(): string | undefined {
    const { __p } = useI18N();
    const { restricted } = useWorkHours();
    const reopening = useReopening();
    if (!restricted.calls) return undefined;
    return reopening
        ? __p(
              'work-hours',
              'Outside working hours: calls are unavailable until %s.',
              reopening,
          )
        : __p('work-hours', 'Outside working hours: calls are unavailable.');
}
