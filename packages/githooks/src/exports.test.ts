import {
    generateExports,
    packageImports,
    resolveExport,
    subpathOf,
} from '@busypeople/githooks/exports';

import { describe, it } from 'vitest';

describe('@busypeople/githooks/exports', () => {
    describe.concurrent('resolveExport', () => {
        const exports = {
            '.': './src/index.ts',
            './*': './src/*.tsx',
            './hooks/*': './src/hooks/*.ts',
            './hooks/theme': './src/hooks/theme/index.tsx',
            './styles.css': './src/styles.css',
        };

        it.concurrent.for<[string, string | undefined]>([
            ['.', './src/index.ts'],
            ['./styles.css', './src/styles.css'],
            ['./hooks/theme', './src/hooks/theme/index.tsx'],
            ['./hooks/use-x', './src/hooks/use-x.ts'],
            ['./pages/a/b', './src/pages/a/b.tsx'],
        ])('%s → %s', ([subpath, expected], { expect }) => {
            expect(resolveExport(exports, subpath)).toBe(expected);
        });

        it('returns undefined when no key matches', ({ expect }) => {
            expect(
                resolveExport({ './lib/*': './src/lib/*.ts' }, './hooks/x'),
            ).toBeUndefined();
        });
    });

    describe.concurrent('subpathOf', () => {
        it.concurrent.for<[string, string | undefined]>([
            ['src/pages/a.tsx', './pages/a'],
            ['src/pages/a/schema.ts', './pages/a/schema'],
            ['src/pages/a/index.tsx', './pages/a'],
            ['src/index.ts', '.'],
            ['src/pages/a.test.tsx', undefined],
            ['src/pages/a.stories.tsx', undefined],
            ['src/vite-env.d.ts', undefined],
            ['src/styles.css', undefined],
            ['package.json', undefined],
        ])('%s → %s', ([file, expected], { expect }) => {
            expect(subpathOf(file)).toBe(expected);
        });
    });

    describe('generateExports', () => {
        it('lists every file the wildcard misses, sorted', ({ expect }) => {
            const exports = generateExports(
                [
                    'package.json',
                    'src/router.tsx',
                    'src/router/lazy.tsx',
                    'src/pages/a/index.tsx',
                    'src/pages/a/schema.ts',
                    'src/pages/a/schema.test.ts',
                    'src/styles.css',
                ],
                { './styles.css': './src/styles.css' },
            );
            expect(exports).toEqual({
                './*': './src/*.tsx',
                './pages/a': './src/pages/a/index.tsx',
                './pages/a/schema': './src/pages/a/schema.ts',
                './styles.css': './src/styles.css',
            });
            expect(Object.keys(exports)).toEqual(
                [...Object.keys(exports)].sort(),
            );
        });
    });

    describe.concurrent('packageImports', () => {
        it('finds static, dynamic, side effect and CSS imports', ({
            expect,
        }) => {
            const text = [
                "import { a } from '@busypeople/ui/components/a';",
                "import '@busypeople/app/styles.css';",
                "const b = import('@busypeople/app/pages/b');",
                "@import '@busypeople/ui/styles.css';",
                "import url from '@busypeople/ui/assets/x.tflite?url';",
                "import c from '@busypeople/lib';",
            ].join('\n');
            expect(
                packageImports('f.ts', text).map(
                    ({ name, subpath }) => `${name} ${subpath}`,
                ),
            ).toEqual([
                '@busypeople/ui ./components/a',
                '@busypeople/app ./styles.css',
                '@busypeople/app ./pages/b',
                '@busypeople/ui ./styles.css',
                '@busypeople/ui ./assets/x.tflite',
                '@busypeople/lib .',
            ]);
        });

        it('skips template literals and plain strings', ({ expect }) => {
            const text = [
                "lines.push(`import x from '@busypeople/locales/${code}';`);",
                "const name = '@busypeople/ui';",
            ].join('\n');
            expect(packageImports('f.ts', text)).toEqual([]);
        });
    });
});
