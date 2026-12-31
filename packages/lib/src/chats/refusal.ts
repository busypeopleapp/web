import { getServiceErrorCode } from '@busypeople/lib/error/service.error';
import { capitalize } from '@busypeople/lib/strings/utils';
import { ResterrorsErrorTypeEnum } from '@busypeople/server/client/api';

/**
 * Why the server refused a bot's button, or its form: `over` for good, or
 * the bot is only `away` for now.
 */
export type BotRefusal = 'away' | 'over';

/**
 * Whether a refused callback or form is over, or can be tried again later;
 * null for any other error, which says nothing of it (an older server gives
 * the same type to all).
 *
 * @param error - What the request was refused with.
 */
export function botRefusal(error: unknown): BotRefusal | null {
    switch (getServiceErrorCode(error)) {
        case ResterrorsErrorTypeEnum.BotUnavailable:
            return 'away';
        case ResterrorsErrorTypeEnum.ButtonOver:
        case ResterrorsErrorTypeEnum.FormOver:
            return 'over';
        default:
            return null;
    }
}

/**
 * What the server says of an error, as a sentence, also when its type is
 * newer than this app: its first detail, else its message, which only names
 * the kind of error. Null when it says nothing.
 *
 * @param error - What the request was refused with.
 */
export function refusalText(error: unknown): null | string {
    const data = (error as null | { response?: { data?: unknown } } | undefined)
        ?.response?.data;
    if (typeof data !== 'object' || data === null) return null;
    const { details, message } = data as Record<string, unknown>;
    const said = [...(Array.isArray(details) ? details : []), message].find(
        (text): text is string => typeof text === 'string' && !!text.trim(),
    );
    return said ? capitalize(said.trim()) : null;
}
