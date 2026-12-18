import { defineConfig } from 'vitest/config';

export default defineConfig({
    test: {
        include: ['src/**/*.test.?(c|m)[jt]s?(x)'],
        // junit.xml is the test report of the CI test job.
        outputFile: { junit: 'junit.xml' },
        reporters: ['default', 'junit'],
    },
});
