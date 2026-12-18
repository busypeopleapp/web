import path from 'node:path';
import { defineConfig } from 'vitest/config';

// Unit tests for logic without UI (request bodies, rules). Components are
// tested with stories in @busypeople/ui.
export default defineConfig({
    resolve: {
        alias: {
            '@busypeople/app': path.resolve(import.meta.dirname, './src'),
        },
    },
    test: {
        include: ['src/**/*.test.?(c|m)[jt]s?(x)'],
        // junit.xml is the test report of the CI test job.
        outputFile: { junit: 'junit.xml' },
        reporters: ['default', 'junit'],
    },
});
