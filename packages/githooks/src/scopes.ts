import picomatch from 'picomatch';

/** Scopes a commit message may use, sorted. */
export const VALID_SCOPES = [
    'api', // packages/server: the OpenAPI spec and client generation
    'app', // packages/app: the app's pages, layouts and routes
    'documentation', // READMEs, Storybook docs, the changelog
    'general', // not tied to a specific area, never auto-removed
    'lib', // packages/lib: framework-free helpers
    'tooling', // build, CI, git hooks, lint and TS configs, agent instructions
    'translations', // packages/locales: catalogs and their tooling
    'ui', // packages/ui: components, hooks, layouts
    'web', // apps/web: the browser's entry point
] as const;

/** A valid commit scope. */
export type Scope = (typeof VALID_SCOPES)[number];

/**
 * Glob → scope. A path matching several globs needs all their scopes. Every
 * tracked path must match at least one (scopes.test.ts checks it).
 */
export const PATH_TO_SCOPE: Readonly<Record<string, Scope>> = {
    '**/*.mdx': 'documentation',
    '**/README.md': 'documentation',
    '.claude/skills': 'tooling',
    '.editorconfig': 'tooling',
    '.github/**': 'tooling',
    '.gitignore': 'tooling',
    '.gitlab-ci.yml': 'tooling',
    '.husky/**': 'tooling',
    '.lintstagedrc.json': 'tooling',
    '.lintstagedrc.mjs': 'tooling',
    '.nvmrc': 'tooling',
    '.prettierrc': 'tooling',
    'AGENTS.md': 'tooling',
    'apps/web/**': 'web',
    'CHANGELOG.md': 'documentation',
    'CLAUDE.md': 'tooling',
    'cliff.toml': 'tooling',
    'CODE_OF_CONDUCT.md': 'documentation',
    'commitlint.config.ts': 'tooling',
    'CONTRIBUTING.md': 'documentation',
    'knip.json': 'tooling',
    'LICENSE.md': 'documentation',
    'package.json': 'tooling',
    'packages/app/**': 'app',
    'packages/eslintconfig/**': 'tooling',
    'packages/githooks/**': 'tooling',
    'packages/lib/**': 'lib',
    'packages/locales/**': 'translations',
    'packages/server/**': 'api',
    'packages/tsconfig/**': 'tooling',
    'packages/ui/**': 'ui',
    'pnpm-lock.yaml': 'tooling',
    'pnpm-workspace.yaml': 'tooling',
    'SECURITY.md': 'documentation',
    'skills/**': 'tooling',
    'turbo.json': 'tooling',
};

const matchers = Object.entries(PATH_TO_SCOPE).map(
    ([glob, scope]) => [picomatch(glob, { dot: true }), scope] as const,
);

/** The scopes a path needs, empty when no glob matches it. */
export function scopesForPath(path: string): Scope[] {
    return matchers.filter(([match]) => match(path)).map(([, scope]) => scope);
}

/** Scope → the paths that need it, for a list of staged paths. */
export function neededScopes(paths: string[]): Map<Scope, string[]> {
    const needed = new Map<Scope, string[]>();
    for (const path of paths) {
        for (const scope of new Set(scopesForPath(path))) {
            needed.set(scope, [...(needed.get(scope) ?? []), path]);
        }
    }
    return needed;
}
