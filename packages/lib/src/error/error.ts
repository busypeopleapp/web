import {
    getServiceError,
    getServiceErrorCode,
    isServiceError,
} from '@busypeople/lib/error/service.error';

/**
 * Ensures that the provided value is an Error or transforms it into an Error.
 */
export function toError(val: unknown): Error {
    if (val instanceof Error) {
        return val;
    }

    if (isServiceError(val)) {
        const serviceError = getServiceError(val)!;
        return new Error(
            `Service error: ${serviceError.message} (code: ${getServiceErrorCode(val)})`,
        );
    }

    if (typeof val === 'string') {
        return new Error(val);
    }

    return new Error('Unknown error');
}
