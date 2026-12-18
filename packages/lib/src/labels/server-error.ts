import { getServiceError } from '@busypeople/lib/error/service.error';
import type { LabelFilterErrorCode } from '@busypeople/lib/labels/filter';

/** A label filter the server refused: why, and where. */
export interface ILabelFilterServerError {
    /** An unknown category's name. */
    category?: string;
    /** The server's message, translated. */
    message: string;
    /** Where it fails, in code points of the NFC text. */
    offset?: number;
    /** Why it can't be read (an invalid filter). */
    reason?: LabelFilterErrorCode;
    /** An unknown value's name (with `category`). */
    value?: string;
}

const REASONS: Record<string, LabelFilterErrorCode> = {
    end: 'end',
    list: 'list',
    name: 'name',
    too_complex: 'too-complex',
    too_deep: 'too-deep',
    too_long: 'too-long',
    unexpected: 'unexpected',
};

/**
 * A label filter error from a server error: an invalid filter (`reason:`,
 * `offset:` details) or an unknown name (`category:`, `value:`). Null for
 * any other error.
 */
export function labelFilterServerError(
    err: unknown,
): ILabelFilterServerError | null {
    const error = getServiceError(err);
    if (!error) return null;
    const found: ILabelFilterServerError = { message: error.message };
    for (const detail of error.details ?? []) {
        const at = detail.indexOf(':');
        if (at < 0) continue;
        const key = detail.slice(0, at);
        const rest = detail.slice(at + 1);
        if (key === 'reason' && REASONS[rest]) found.reason = REASONS[rest];
        else if (key === 'offset' && /^\d+$/.test(rest))
            found.offset = Number(rest);
        else if (key === 'category') found.category = rest;
        else if (key === 'value') found.value = rest;
    }
    return found.reason || found.category ? found : null;
}
