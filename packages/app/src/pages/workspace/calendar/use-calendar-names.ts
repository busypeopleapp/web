import type { CalendarsCalendarOutput as Calendar } from '@busypeople/server/client/api';
import useAPI from '@busypeople/ui/hooks/api/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import {
    useMemberName,
    useMembers,
} from '@busypeople/ui/hooks/members/use-member';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';

/**
 * Names of calendars as shown: their own, else their owner's for a default
 * calendar never renamed, else "Someone's calendar (busy only)" for
 * another member's private one. Also the owner's name of each.
 */
export function useCalendarNames(calendars: Calendar[]): {
    nameOf: (c: Calendar) => string;
    ownerName: (c: Calendar) => string;
} {
    const { __ } = useI18N();
    const memberName = useMemberName();
    const { workspaces: api } = useAPI();
    const { workspace } = useWorkspace();
    const owners = useMembers(
        api,
        workspace?.id,
        calendars.flatMap((c) => (c.owner ? [c.owner] : [])),
    );
    const ownerName = (c: Calendar) => {
        // No owner, or one erased: a former member.
        return memberName(c.owner ? owners[c.owner] : null);
    };
    const nameOf = (c: Calendar) =>
        c.name ??
        (c.default
            ? ownerName(c)
            : __('%s’s calendar (busy only)', ownerName(c)));
    return { nameOf, ownerName };
}
