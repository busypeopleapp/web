import { getServiceError } from '@busypeople/lib/error/service.error';

import axios, {
    type AxiosAdapter,
    type AxiosError,
    type AxiosInstance,
    type AxiosResponse,
    type InternalAxiosRequestConfig,
} from 'axios';
import type { Logger } from 'tslog';

/** The HTTP client the API instances share. */
export type HTTPClient = AxiosInstance;

/** What sends the requests of an HTTP client (axios' adapter). */
export type HTTPAdapter = AxiosAdapter;

/**
 * Creates an axios instance that logs every request it sends.
 *
 * - Request sent and response received: `trace`, with the duration.
 * - Cancelled request: `trace`.
 * - Error response (4xx and 5xx): `warn`, with the status and the service
 *   error type and message when the body is a service error.
 * - No response at all (network, CORS, timeout): `error`.
 *
 * Only the method, URL and status are logged: never headers or bodies, which
 * hold the bearer token and user data.
 *
 * @param logger - Logger to write to.
 * @param adapter - Sends the requests; the browser's own by default.
 */
export function createLoggedAxios(
    logger: Logger<unknown>,
    adapter?: HTTPAdapter,
): AxiosInstance {
    const instance = axios.create(adapter ? { adapter } : undefined);
    const startedAt = new WeakMap<InternalAxiosRequestConfig, number>();

    const describe = (config?: InternalAxiosRequestConfig) =>
        `${(config?.method ?? 'get').toUpperCase()} ${config?.url ?? '?'}`;

    const elapsed = (config?: InternalAxiosRequestConfig) => {
        const start = config ? startedAt.get(config) : undefined;
        return start === undefined
            ? undefined
            : Math.round(performance.now() - start);
    };

    instance.interceptors.request.use((config) => {
        startedAt.set(config, performance.now());
        logger.trace(`→ ${describe(config)}`);
        return config;
    });

    instance.interceptors.response.use(
        (response: AxiosResponse) => {
            logger.trace(
                `← ${response.status} ${describe(response.config)} (${elapsed(response.config)} ms)`,
            );
            return response;
        },
        (error: unknown) => {
            if (axios.isCancel(error)) {
                logger.trace(`✕ ${describe(error.config)} cancelled`);
                return Promise.reject(error);
            }
            if (!axios.isAxiosError(error)) {
                logger.error('unexpected request failure', { error });
                return Promise.reject(error);
            }

            const { config, response } = error as AxiosError;
            const durationMs = elapsed(config);

            if (response) {
                const serviceError = getServiceError(error);
                logger.warn(`← ${response.status} ${describe(config)}`, {
                    durationMs,
                    message: serviceError?.message ?? error.message,
                    status: response.status,
                    type: serviceError?.type,
                });
            } else {
                logger.error(`✕ ${describe(config)} got no response`, {
                    code: error.code,
                    durationMs,
                    message: error.message,
                });
            }
            return Promise.reject(error);
        },
    );

    return instance;
}
