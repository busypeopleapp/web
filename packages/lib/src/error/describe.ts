import { getServiceErrorCode } from '@busypeople/lib/error/service.error';
import type { ResterrorsErrorTypeEnum } from '@busypeople/server/client/api';

import axios from 'axios';

/** Log-safe summary of an error, from {@link describeError}. */
export interface IErrorDescription {
    /** Error message, or the stringified value when it is not an `Error`. */
    message: string;
    /** HTTP status, for an axios error that got a response. */
    status?: number;
    /** Service error type, when the response body is a service error. */
    type?: ResterrorsErrorTypeEnum;
}

/**
 * Summarizes an error for a log line.
 *
 * Never log a caught error object as is: an axios error holds its request
 * config, bearer token included.
 *
 * @param error - The caught value.
 */
export function describeError(error: unknown): IErrorDescription {
    const description: IErrorDescription = {
        message: error instanceof Error ? error.message : String(error),
    };

    if (axios.isAxiosError(error) && error.response) {
        description.status = error.response.status;
    }

    const type = getServiceErrorCode(error);
    if (type !== null) {
        description.type = type;
    }

    return description;
}
