import { storybookTest } from '@storybook/addon-vitest/vitest-plugin';
import { playwright } from '@vitest/browser-playwright';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
const dirname = path.dirname(fileURLToPath(import.meta.url));

// More info at: https://storybook.js.org/docs/next/writing-tests/integrations/vitest-addon
export default defineConfig({
    // Bundled before the tests start. Discovered mid-run, Vite reloads and
    // the stories loading at that moment fail to import (cold CI cache).
    optimizeDeps: {
        include: [
            '@hookform/resolvers/zod',
            '@tiptap/react/menus',
            '@tiptap/suggestion',
            'jsqr',
            'katex',
            'mermaid',
            'prosemirror-collab',
            'qrcode',
            'react-hook-form',
            'zod',
        ],
    },
    plugins: [
        storybookTest({
            configDir: path.join(dirname, '.storybook'),
        }),
    ],
    test: {
        browser: {
            // The stories' bundling and Chromium start together: on the CI
            // runner, over a minute before the browser answers.
            connectTimeout: 240_000,
            enabled: true,
            headless: true,
            instances: [
                {
                    browser: 'chromium',
                },
            ],
            // Reduced motion: no animation (styles.css), so a dialog is
            // visible as soon as it is there.
            provider: playwright({
                contextOptions: { reducedMotion: 'reduce' },
            }),
        },
        // In pull requests (VITEST_CHANGED, the base commit), only the
        // stories whose imports, direct or not, changed since that commit.
        // Nothing affected: nothing to run.
        changed: process.env.VITEST_CHANGED || undefined,
        // Changes the import graph doesn't show run every story: Storybook's
        // setup, the dependencies, and the sources of the generated files
        // (gitignored, so absent from the diff): the API spec, the
        // translations.
        forceRerunTriggers: [
            '**/package.json',
            '**/{vitest,vite}.config.*',
            '**/.storybook/**',
            '**/pnpm-lock.yaml',
            '**/openapi.yaml',
            '**/*.po',
        ],
        name: 'storybook',
        // junit.xml is the test report of the CI test job.
        outputFile: { junit: 'junit.xml' },
        passWithNoTests: !!process.env.VITEST_CHANGED,
        reporters: ['default', 'junit'],
        setupFiles: ['.storybook/vitest.setup.ts'],
        // Some stories run real cryptography (key packages, argon2id).
        testTimeout: 60_000,
    },
});
