import {
    CommitMessageError,
    formatHeader,
    parseHeader,
    run,
} from '@busypeople/githooks/commit-msg';

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'vitest';

const testdata = join(import.meta.dirname, '..', 'testdata');

function read(dir: string, file: string): string | undefined {
    const path = join(dir, file);
    return existsSync(path) ? readFileSync(path, 'utf-8') : undefined;
}

describe('@busypeople/githooks/commit-msg', () => {
    describe.concurrent('fixtures', () => {
        for (const name of readdirSync(testdata).sort()) {
            it.concurrent(name, ({ expect }) => {
                const dir = join(testdata, name);
                const staged = (read(dir, 'staged.txt') ?? '')
                    .split('\n')
                    .filter(Boolean);
                const message = read(dir, 'message.txt') ?? '';
                const error = read(dir, 'error.golden');

                if (error !== undefined) {
                    expect(() => run(message, staged)).toThrow(
                        CommitMessageError,
                    );
                    expect(() => run(message, staged)).toThrow(error.trim());
                    return;
                }
                const result = run(message, staged);
                expect(result.message).toBe(read(dir, 'message.golden'));
            });
        }
    });

    describe.concurrent('run', () => {
        it.concurrent('reports added and removed scopes', ({ expect }) => {
            const result = run('fix(lib): x\n', [
                'apps/web/src/main.tsx',
                'packages/ui/src/index.ts',
            ]);
            expect(result.added).toEqual(['web', 'ui']);
            expect(result.removed).toEqual(['lib']);
            expect(result.scopes).toEqual(['ui', 'web']);
        });

        it.concurrent('rejects an empty message', ({ expect }) => {
            expect(() => run('# only a comment\n\n', [])).toThrow(
                'empty commit message',
            );
        });
    });

    describe.concurrent('parseHeader', () => {
        it.concurrent('parses every part', ({ expect }) => {
            expect(parseHeader('feat(ui, web)!: add a thing')).toEqual({
                breaking: true,
                scopes: ['ui', 'web'],
                subject: 'add a thing',
                type: 'feat',
            });
        });

        it.concurrent('rejects an empty subject', ({ expect }) => {
            expect(() => parseHeader('feat(ui): ')).toThrow(CommitMessageError);
        });

        it.concurrent('reads empty parentheses as no scope', ({ expect }) => {
            expect(parseHeader('chore(): x').scopes).toEqual([]);
        });
    });

    describe.concurrent('formatHeader', () => {
        it.concurrent('drops the parentheses without scopes', ({ expect }) => {
            expect(
                formatHeader({
                    breaking: false,
                    scopes: [],
                    subject: 'x',
                    type: 'chore',
                }),
            ).toBe('chore: x');
        });
    });
});
