import { createLoggedAxios } from '@busypeople/lib/http/logged-axios';

import {
    AxiosError,
    type AxiosAdapter,
    type InternalAxiosRequestConfig,
} from 'axios';
import type { Logger } from 'tslog';
import { describe, it, vi } from 'vitest';

function fakeLogger() {
    return {
        error: vi.fn(),
        trace: vi.fn(),
        warn: vi.fn(),
    };
}

function setup(adapter: AxiosAdapter) {
    const logger = fakeLogger();
    const instance = createLoggedAxios(logger as unknown as Logger<unknown>);
    instance.defaults.adapter = adapter;
    return { instance, logger };
}

function respond(status: number, data: unknown = {}): AxiosAdapter {
    return async (config: InternalAxiosRequestConfig) => {
        const response = {
            config,
            data,
            headers: {},
            status,
            statusText: '',
        };
        if (status >= 400) {
            throw new AxiosError(
                `Request failed with status code ${status}`,
                AxiosError.ERR_BAD_RESPONSE,
                config,
                undefined,
                response,
            );
        }
        return response;
    };
}

describe.concurrent('@busypeople/lib/http/logged-axios', () => {
    describe.concurrent('createLoggedAxios()', () => {
        it.concurrent('sends with the adapter given', async ({ expect }) => {
            const adapter = vi.fn(respond(200, { ok: true }));
            const http = createLoggedAxios(
                fakeLogger() as unknown as Logger<unknown>,
                adapter,
            );
            const res = await http.get('https://api.test/projects');
            expect(res.data).toEqual({ ok: true });
            expect(adapter).toHaveBeenCalledOnce();
        });

        it.concurrent(
            'traces the request and the response',
            async ({ expect }) => {
                const { instance, logger } = setup(respond(200));
                await instance.get('https://api.test/projects');
                expect(logger.trace).toHaveBeenCalledWith(
                    '→ GET https://api.test/projects',
                );
                expect(logger.trace).toHaveBeenCalledWith(
                    expect.stringMatching(
                        /^← 200 GET https:\/\/api\.test\/projects \(\d+ ms\)$/,
                    ),
                );
                expect(logger.warn).not.toHaveBeenCalled();
            },
        );

        it.concurrent(
            'warns on an error response with the service error',
            async ({ expect }) => {
                const { instance, logger } = setup(
                    respond(404, {
                        message: 'no such project',
                        type: 'NotFound',
                    }),
                );
                await expect(
                    instance.delete('https://api.test/projects/1'),
                ).rejects.toThrow();
                expect(logger.warn).toHaveBeenCalledWith(
                    '← 404 DELETE https://api.test/projects/1',
                    expect.objectContaining({
                        message: 'no such project',
                        status: 404,
                    }),
                );
                expect(logger.error).not.toHaveBeenCalled();
            },
        );

        it.concurrent(
            'logs an error when there is no response',
            async ({ expect }) => {
                const { instance, logger } = setup(async (config) => {
                    throw new AxiosError(
                        'Network Error',
                        AxiosError.ERR_NETWORK,
                        config,
                    );
                });
                await expect(
                    instance.get('https://api.test/projects'),
                ).rejects.toThrow('Network Error');
                expect(logger.error).toHaveBeenCalledWith(
                    '✕ GET https://api.test/projects got no response',
                    expect.objectContaining({ code: AxiosError.ERR_NETWORK }),
                );
                expect(logger.warn).not.toHaveBeenCalled();
            },
        );

        it.concurrent(
            'traces a cancelled request without warning',
            async ({ expect }) => {
                const controller = new AbortController();
                controller.abort();
                const { instance, logger } = setup(respond(200));
                await expect(
                    instance.get('https://api.test/projects', {
                        signal: controller.signal,
                    }),
                ).rejects.toThrow();
                expect(logger.trace).toHaveBeenCalledWith(
                    expect.stringContaining('cancelled'),
                );
                expect(logger.warn).not.toHaveBeenCalled();
                expect(logger.error).not.toHaveBeenCalled();
            },
        );
    });
});
