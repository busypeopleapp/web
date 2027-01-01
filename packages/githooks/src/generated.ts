import picomatch from 'picomatch';

/**
 * Generated files and build output: gitignored, rebuilt by `pnpm generate`
 * or by the build, never committed. Keep in sync with the root .gitignore.
 */
const GENERATED_GLOBS = [
    'packages/server/src/client/**',
    'packages/server/src/zod/**',
    'packages/locales/src/generated/**',
    'packages/ui/src/assets/call-effects/*.tflite',
    'packages/ui/src/assets/call-effects/*.mjs',
    'packages/ui/src/assets/call-effects/MEDIAPIPE_NOTICE.txt',
    'packages/ui/src/lib/pdf-cmaps.ts',
    '**/dist/**',
    '**/storybook-static/**',
    '**/coverage/**',
    '**/.turbo/**',
    '**/*.tsbuildinfo',
] as const;

const isMatch = picomatch([...GENERATED_GLOBS], { dot: true });

/** The paths of the list that are generated files. */
export function generatedPaths(paths: string[]): string[] {
    return paths.filter((path) => isMatch(path));
}
