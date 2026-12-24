import { playwright } from '@vitest/browser-playwright';
import path from 'node:path';
import { defineConfig } from 'vitest/config';

const alias = {
    '@busypeople/app': path.resolve(import.meta.dirname, './src'),
};

export default defineConfig({
    test: {
        // junit.xml is the test report of the CI test job.
        outputFile: { junit: 'junit.xml' },
        projects: [
            {
                // Unit tests for logic without UI (request bodies, rules).
                // Components are tested with stories in @busypeople/ui.
                resolve: { alias },
                test: {
                    exclude: ['src/**/*.browser.test.tsx'],
                    include: ['src/**/*.test.?(c|m)[jt]s?(x)'],
                    name: 'unit',
                },
            },
            {
                // What only the app can render (its roots, with the real
                // providers), and so no story in @busypeople/ui shows: in
                // headless Chromium, as the stories run.
                resolve: { alias },
                test: {
                    browser: {
                        enabled: true,
                        headless: true,
                        instances: [{ browser: 'chromium' }],
                        // A device's time zone that is neither UTC nor a
                        // whole number of hours from it.
                        provider: playwright({
                            contextOptions: { timezoneId: 'Asia/Kolkata' },
                        }),
                    },
                    include: ['src/**/*.browser.test.tsx'],
                    name: 'browser',
                    testTimeout: 30_000,
                },
            },
        ],
        reporters: ['default', 'junit'],
    },
});
