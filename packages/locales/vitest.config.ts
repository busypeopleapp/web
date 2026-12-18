import { defineConfig } from 'vitest/config';

export default defineConfig({
    test: {
        // junit.xml is the test report of the CI test job.
        outputFile: { junit: 'junit.xml' },
        reporters: ['default', 'junit'],
        include: ['src/**/*.test.?(c|m)[jt]s?(x)'],
    },
});
