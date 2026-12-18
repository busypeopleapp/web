import debounce from '@busypeople/lib/async/debounce';

import { describe, it } from 'vitest';

describe.concurrent('@busypeople/lib/async/debounce', () => {
    describe.concurrent('debounce()', () => {
        it.concurrent('does its job', async ({ expect }) => {
            let i = 0;
            const fn = () => {
                i++;
            };
            const fn2 = () => {
                i++;
            };
            Array.from({ length: 1000 }).map(() =>
                debounce('the test', fn, 100),
            );
            Array.from({ length: 1000 }).map(() =>
                debounce('the test', fn2, 100),
            );
            await new Promise((resolve) => setTimeout(resolve, 200));
            expect(i).to.equal(1);
        });

        it.concurrent(
            'does not execute when signal is aborted before call',
            async ({ expect }) => {
                let called = false;
                const abort = new AbortController();
                abort.abort();
                debounce(
                    'aborted-before',
                    () => (called = true),
                    50,
                    abort.signal,
                );
                await new Promise((resolve) => setTimeout(resolve, 100));
                expect(called).to.equal(false);
            },
        );

        it.concurrent(
            'cancels pending call when signal is aborted',
            async ({ expect }) => {
                let called = false;
                const abort = new AbortController();
                debounce(
                    'aborted-during',
                    () => (called = true),
                    100,
                    abort.signal,
                );
                abort.abort();
                await new Promise((resolve) => setTimeout(resolve, 200));
                expect(called).to.equal(false);
            },
        );

        it.concurrent(
            'executes normally when signal is not aborted',
            async ({ expect }) => {
                let called = false;
                const abort = new AbortController();
                debounce(
                    'not-aborted',
                    () => (called = true),
                    50,
                    abort.signal,
                );
                await new Promise((resolve) => setTimeout(resolve, 100));
                expect(called).to.equal(true);
            },
        );

        it.concurrent(
            'aborting first call does not cancel a subsequent call without signal',
            async ({ expect }) => {
                let result = '';
                const abort = new AbortController();
                debounce(
                    'abort-then-replace',
                    () => (result = 'first'),
                    100,
                    abort.signal,
                );
                debounce('abort-then-replace', () => (result = 'second'), 100);
                abort.abort();
                await new Promise((resolve) => setTimeout(resolve, 200));
                expect(result).to.equal('second');
            },
        );
    });
});
