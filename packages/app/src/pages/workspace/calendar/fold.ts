/** How many shared calendars the sidebar shows before folding the rest. */
const SHARED_SHOWN = 5;

/**
 * Splits calendars into those shown and those folded under "See all": past
 * `max`, the ones opened least lately (or never) fold. The open one always
 * shows. Both keep the list's order.
 *
 * @param recent - Ids opened lately, most recent first.
 * @param active - The calendar open now, if any.
 */
export function foldCalendars<T extends { id: string }>(
    calendars: T[],
    recent: string[],
    active?: string,
    max = SHARED_SHOWN,
): { folded: T[]; shown: T[] } {
    if (calendars.length <= max) return { folded: [], shown: calendars };
    const rank = (id: string) => {
        const index = recent.indexOf(id);
        return index < 0 ? Number.POSITIVE_INFINITY : index;
    };
    const kept = new Set(
        [...calendars]
            .map((c, order) => ({ id: c.id, order }))
            .sort((a, b) => rank(a.id) - rank(b.id) || a.order - b.order)
            .slice(0, max)
            .map((c) => c.id),
    );
    if (active && calendars.some((c) => c.id === active)) kept.add(active);
    return {
        folded: calendars.filter((c) => !kept.has(c.id)),
        shown: calendars.filter((c) => kept.has(c.id)),
    };
}
