import { generatedPaths } from '@busypeople/githooks/generated';
import {
    CheckError,
    checkBranch,
    checkForbidden,
    checkGenerated,
} from '@busypeople/githooks/pre-commit';

import { describe, it } from 'vitest';

describe('@busypeople/githooks/pre-commit', () => {
    describe.concurrent('checkBranch', () => {
        it.concurrent('refuses main and next', ({ expect }) => {
            expect(() => checkBranch('main')).toThrow(CheckError);
            expect(() => checkBranch('main')).toThrow('git switch -c <branch>');
            expect(() => checkBranch('next')).toThrow('Committing on next');
        });

        it.concurrent('allows other branches', ({ expect }) => {
            expect(() => checkBranch('chore/git-workflow')).not.toThrow();
            expect(() => checkBranch('')).not.toThrow();
        });
    });

    describe.concurrent('checkGenerated', () => {
        it.concurrent('refuses generated files', ({ expect }) => {
            expect(() =>
                checkGenerated([
                    'apps/web/src/App.tsx',
                    'packages/server/src/client/api.ts',
                ]),
            ).toThrow('packages/server/src/client/api.ts');
        });

        it.concurrent('allows source files', ({ expect }) => {
            expect(() =>
                checkGenerated([
                    'packages/locales/src/fr_FR.ts',
                    'packages/server/openapi.yaml',
                ]),
            ).not.toThrow();
        });
    });

    describe.concurrent('checkForbidden', () => {
        it.concurrent('refuses CHANGELOG.md', ({ expect }) => {
            expect(() => checkForbidden(['CHANGELOG.md'])).toThrow(
                'the main pipeline regenerates it',
            );
        });

        it.concurrent('allows other files', ({ expect }) => {
            expect(() => checkForbidden(['README.md'])).not.toThrow();
        });
    });

    describe.concurrent('generatedPaths', () => {
        it.concurrent.for<[string, boolean]>([
            ['packages/server/src/client/api.ts', true],
            ['packages/server/src/zod/zod.gen.ts', true],
            ['packages/locales/src/generated/fr_FR.ts', true],
            ['packages/locales/src/generated/list.ts', true],
            [
                'packages/ui/src/assets/call-effects/selfie_multiclass_256x256.tflite',
                true,
            ],
            ['packages/ui/src/lib/pdf-cmaps.ts', true],
            ['packages/ui/src/assets/call-backgrounds/jungle.webp', false],
            ['apps/web/dist/index.html', true],
            ['packages/ui/storybook-static/index.html', true],
            ['packages/lib/coverage/index.html', true],
            ['packages/ui/tsconfig.tsbuildinfo', true],
            ['.turbo/cache/x', true],
            ['packages/locales/src/fr_FR.ts', false],
            ['packages/locales/src/list.ts', false],
            ['packages/server/openapi.yaml', false],
            ['pnpm-lock.yaml', false],
        ])('%s', ([path, generated], { expect }) => {
            expect(generatedPaths([path]).length > 0).toBe(generated);
        });
    });
});
