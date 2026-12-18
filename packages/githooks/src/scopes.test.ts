import {
    neededScopes,
    PATH_TO_SCOPE,
    scopesForPath,
    VALID_SCOPES,
} from '@busypeople/githooks/scopes';

import { execFileSync } from 'node:child_process';
import { describe, it } from 'vitest';

describe('@busypeople/githooks/scopes', () => {
    it('maps every tracked path to a scope', ({ expect }) => {
        const tracked = execFileSync('git', ['ls-files', '--full-name', ':/'], {
            encoding: 'utf-8',
        })
            .split('\n')
            .filter(Boolean);
        expect(tracked.length).toBeGreaterThan(0);
        expect(
            tracked.filter((path) => scopesForPath(path).length === 0),
        ).toEqual([]);
    });

    it('only maps to valid scopes', ({ expect }) => {
        for (const scope of Object.values(PATH_TO_SCOPE)) {
            expect(VALID_SCOPES).toContain(scope);
        }
    });

    it('keeps the scopes sorted', ({ expect }) => {
        expect([...VALID_SCOPES]).toEqual([...VALID_SCOPES].sort());
    });

    describe.concurrent('scopesForPath', () => {
        it.concurrent.for<[string, string[]]>([
            ['apps/web/src/App.tsx', ['web']],
            ['packages/app/src/App.tsx', ['app']],
            ['packages/ui/src/components/ui/button.tsx', ['ui']],
            ['packages/ui/src/hooks/logger/docs.mdx', ['documentation', 'ui']],
            ['packages/ui/README.md', ['documentation', 'ui']],
            ['README.md', ['documentation']],
            ['CHANGELOG.md', ['documentation']],
            ['LICENSE.md', ['documentation']],
            ['CONTRIBUTING.md', ['documentation']],
            ['CODE_OF_CONDUCT.md', ['documentation']],
            ['SECURITY.md', ['documentation']],
            ['.lintstagedrc.mjs', ['tooling']],
            ['packages/lib/src/http/logged-axios.ts', ['lib']],
            ['packages/server/openapi.yaml', ['api']],
            ['packages/locales/locales/fr_FR/default.po', ['translations']],
            ['packages/githooks/src/scopes.ts', ['tooling']],
            ['.husky/pre-commit', ['tooling']],
            ['.gitlab-ci.yml', ['tooling']],
            ['knip.json', ['tooling']],
            ['pnpm-lock.yaml', ['tooling']],
            ['skills/i18n/SKILL.md', ['tooling']],
            ['.claude/skills', ['tooling']],
            ['somewhere/else.txt', []],
        ])('%s', ([path, scopes], { expect }) => {
            expect(scopesForPath(path).sort()).toEqual(scopes);
        });
    });

    it('groups paths by scope', ({ expect }) => {
        const needed = neededScopes([
            'apps/web/src/App.tsx',
            'apps/web/src/main.tsx',
            'packages/ui/README.md',
        ]);
        expect(Object.fromEntries(needed)).toEqual({
            documentation: ['packages/ui/README.md'],
            ui: ['packages/ui/README.md'],
            web: ['apps/web/src/App.tsx', 'apps/web/src/main.tsx'],
        });
    });
});
