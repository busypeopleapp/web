import { minutesOf, WEEKDAYS } from '@busypeople/lib/work-hours/schedule';
import type { WorkspacesWorkHoursOutput } from '@busypeople/server/client/api';

import { DateTime, Info } from 'luxon';

/**
 * When the working state changes next, for "until …" texts: the week day and
 * time in the viewer's zone, then the workspace's time when its zone differs
 * (`Monday 08:00 (09:00 Europe/Paris)`).
 *
 * @param luxonCode - The BCP 47 locale tag.
 * @param viewerZone - The user's time zone.
 */
export function formatChange(
    at: DateTime,
    workspaceZone: string,
    luxonCode: string,
    viewerZone: string,
): string {
    const local = at.setZone(viewerZone).setLocale(luxonCode);
    const text = `${local.toFormat('cccc')} ${local.toLocaleString(DateTime.TIME_SIMPLE)}`;
    const remote = at.setZone(workspaceZone).setLocale(luxonCode);
    return remote.offset === local.offset
        ? text
        : `${text} (${remote.toLocaleString(DateTime.TIME_SIMPLE)} ${workspaceZone})`;
}

/** A workspace time (`HH:MM`, `24:00`) in the locale's time format. */
function formatTime(time: string, luxonCode: string): string {
    const minutes = minutesOf(time) % 1440;
    return DateTime.fromObject({
        hour: Math.floor(minutes / 60),
        minute: minutes % 60,
    })
        .setLocale(luxonCode)
        .toLocaleString(DateTime.TIME_SIMPLE);
}

/**
 * The working ranges of each week day, Monday first, for display: the day's
 * name and its ranges (`08:00 – 12:00`), none when not worked.
 */
export function weekSchedule(
    hours: WorkspacesWorkHoursOutput,
    luxonCode: string,
): Array<{ day: string; ranges: string[] }> {
    const names = Info.weekdays('long', { locale: luxonCode });
    return WEEKDAYS.map((key, index) => ({
        day: names[index] ?? key,
        ranges: [...(hours.schedule[key] ?? [])]
            .sort((a, b) => minutesOf(a.start) - minutesOf(b.start))
            .map(
                (r) =>
                    `${formatTime(r.start, luxonCode)} – ${formatTime(r.end, luxonCode)}`,
            ),
    }));
}
