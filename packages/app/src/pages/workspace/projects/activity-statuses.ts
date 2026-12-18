import type { IStatusesChange } from '@busypeople/lib/projects/groups';
import type { GetFunc, GetNFunc } from '@busypeople/ui/hooks/i18n/context';
import useI18N from '@busypeople/ui/hooks/i18n/use';

/** A status an activity names: null for todo, its name at the time. */
export type ActivityStatus =
    null | { id: string; name?: null | string } | undefined;

/**
 * The statuses a status change left and reached, by name ("Todo" for
 * none). Null for a change recorded before they were kept: both empty.
 */
function statusChangeNames(
    __: GetFunc,
    from: ActivityStatus,
    to: ActivityStatus,
): null | { from: string; to: string } {
    if (!from && !to) return null;
    const name = (status: ActivityStatus) =>
        status ? status.name || __('a deleted status') : __('Todo');
    return { from: name(from), to: name(to) };
}

/**
 * What became of a project's statuses, said after a move or a switch:
 * "kept a copy of the group's statuses", or "3 statuses replaced, 12 tasks
 * back to Todo, 1 board reset".
 */
function statusesChangeSummary(
    __: GetFunc,
    __n: GetNFunc,
    change: IStatusesChange,
): string {
    if (change.kind === 'copied') {
        return __("kept a copy of the group's statuses");
    }
    const parts = [
        change.removed.length
            ? __n(
                  '%d status replaced',
                  '%d statuses replaced',
                  change.removed.length,
                  change.removed.length,
              )
            : __("now uses the group's statuses"),
    ];
    if (change.tasksReset) {
        parts.push(
            __n(
                '%d task back to Todo',
                '%d tasks back to Todo',
                change.tasksReset,
                change.tasksReset,
            ),
        );
    }
    if (change.boardsReset) {
        parts.push(
            __n(
                '%d board reset',
                '%d boards reset',
                change.boardsReset,
                change.boardsReset,
            ),
        );
    }
    return parts.join(', ');
}

/** The texts of the activities about statuses, translated. */
export interface IStatusesActivityTexts {
    /** See {@link statusChangeNames}. */
    changeNames: (
        from: ActivityStatus,
        to: ActivityStatus,
    ) => null | { from: string; to: string };
    /** See {@link statusesChangeSummary}. */
    changeSummary: (change: IStatusesChange) => string;
}

/** The texts of the activities about statuses, in the user's language. */
export function useStatusesActivityTexts(): IStatusesActivityTexts {
    const { __, __n } = useI18N();
    return {
        changeNames: (from, to) => statusChangeNames(__, from, to),
        changeSummary: (change) => statusesChangeSummary(__, __n, change),
    };
}
