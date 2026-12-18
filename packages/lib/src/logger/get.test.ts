import { getLogger } from '@busypeople/lib/logger/get';

import { Logger } from 'tslog';
import { describe, it, vi } from 'vitest';

describe.concurrent('@busypeople/lib/logger/get', () => {
    describe.concurrent('getLogger()', () => {
        it.concurrent(
            'returns a sub-logger from the provided logger',
            ({ expect }) => {
                const parent = new Logger({ type: 'hidden' });
                const child = getLogger('test', parent);
                expect(child).toBeInstanceOf(Logger);
                expect(child.settings.name).toBe('test');
            },
        );

        it.concurrent(
            'returns a hidden sub-logger when no logger is provided',
            ({ expect }) => {
                const child = getLogger('test');
                expect(child).toBeInstanceOf(Logger);
                expect(child.settings.name).toBe('test');
                expect(child.settings.type).toBe('hidden');
            },
        );

        it.concurrent(
            'returns a hidden sub-logger when logger is undefined',
            ({ expect }) => {
                const child = getLogger('test', undefined);
                expect(child).toBeInstanceOf(Logger);
                expect(child.settings.name).toBe('test');
            },
        );

        it.concurrent(
            'uses hidden type with collapsed transport on the sub-logger',
            ({ expect }) => {
                const parent = new Logger({ type: 'pretty' });
                const child = getLogger('child', parent);
                expect(child.settings.type).toBe('hidden');
                expect(child.settings.attachedTransports).toHaveLength(1);
            },
        );

        it('logs through the collapsed transport with level and name', ({
            expect,
        }) => {
            const log = vi.spyOn(console, 'log').mockImplementation(() => {});
            try {
                const parent = new Logger({ name: 'root', type: 'hidden' });
                getLogger('child', parent).info('hello');
                expect(log).toHaveBeenCalledWith(
                    '%cINFO%c root > child',
                    'color: dodgerblue',
                    '',
                    'hello',
                );
            } finally {
                log.mockRestore();
            }
        });
    });
});
