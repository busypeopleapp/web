/** A web address in a text: up to a space or a closing bracket. */
const URL_PATTERN = /https?:\/\/[^\s<>()"']+[^\s<>()"'.,;:!?]/i;

/**
 * The event's link (a video call…): the first web address in its location,
 * else in its description; null when none.
 */
export function eventLink(
    location: null | string | undefined,
    description: null | string | undefined,
): null | string {
    return (
        URL_PATTERN.exec(location ?? '')?.[0] ??
        URL_PATTERN.exec(description ?? '')?.[0] ??
        null
    );
}

/**
 * How many guests come: those who accepted, and those who answered maybe.
 * The organizer, not a guest, isn't counted.
 */
export function guestCounts(
    attendees: Array<{ answer: string }> | null | undefined,
): { maybe: number; yes: number } {
    let yes = 0;
    let maybe = 0;
    for (const a of attendees ?? []) {
        if (a.answer === 'accepted') yes++;
        else if (a.answer === 'tentative') maybe++;
    }
    return { maybe, yes };
}

/** A length in minutes, short: `45 min`, `1 h`, `1 h 30`, `2 d`. */
export function formatLength(minutes: number): string {
    if (minutes >= 24 * 60 && minutes % (24 * 60) === 0) {
        return `${minutes / (24 * 60)} d`;
    }
    const h = Math.floor(minutes / 60);
    const m = Math.round(minutes % 60);
    if (!h) return `${m} min`;
    return m ? `${h} h ${String(m).padStart(2, '0')}` : `${h} h`;
}

/** A guest's answer, as given to the event or to one occurrence. */
export interface IGuestAnswer {
    answer: string;
    comment?: string;
    user: string;
}

/**
 * Each guest's answer for one occurrence: the one given to it alone, else
 * the one given to the event (the series).
 *
 * @param occurrence - The occurrence's original start (RFC 3339).
 */
export function answersFor(
    attendees: IGuestAnswer[] | null | undefined,
    occurrenceAnswers:
        Array<IGuestAnswer & { occurrence: string }> | null | undefined,
    occurrence: string,
): IGuestAnswer[] {
    const at = Date.parse(occurrence);
    return (attendees ?? []).map((a) => {
        const own = occurrenceAnswers?.find(
            (o) => o.user === a.user && Date.parse(o.occurrence) === at,
        );
        return own
            ? { answer: own.answer, comment: own.comment, user: a.user }
            : { answer: a.answer, comment: a.comment, user: a.user };
    });
}
