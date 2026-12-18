import { isOutsideWorkHoursError } from '@busypeople/lib/error/service.error';
import type { WorkRestriction } from '@busypeople/lib/work-hours/schedule';

/** Called with the restriction a refused request fell under, when known. */
type RefusalListener = (restriction: WorkRestriction | null) => void;

const listeners = new Set<RefusalListener>();

/**
 * The restriction a request URL falls under: calls first (they live under
 * `/chats/{id}/calls`), then chats and calendars.
 */
export function restrictionOfURL(
    url: string | undefined,
): WorkRestriction | null {
    const path = (url ?? '').split('?')[0] ?? '';
    if (/\/calls(\/|$)/.test(path)) return 'calls';
    if (/\/chats(\/|$)/.test(path)) return 'chat';
    if (/\/calendars(\/|$)/.test(path)) return 'calendar';
    return null;
}

/**
 * Listens to requests refused outside working hours.
 *
 * @returns A function that stops listening.
 */
export function onOutsideWorkHours(listener: RefusalListener): () => void {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}

/**
 * An axios response error handler, for `interceptors.response.use`: tells
 * the listeners about `OutsideWorkHours` refusals, then rejects as before so
 * callers still handle the error.
 */
export function reportOutsideWorkHours(error: unknown): Promise<never> {
    if (isOutsideWorkHoursError(error)) {
        const url = (error as { config?: { url?: string } }).config?.url;
        const restriction = restrictionOfURL(url);
        for (const listener of listeners) listener(restriction);
    }
    return Promise.reject(error);
}
