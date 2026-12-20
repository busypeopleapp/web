/**
 * What React Native's bundler (Metro) can't take: a Vite query in an
 * import (`?url`, the call effects' models and backgrounds). It resolves
 * dynamic imports too, when it bundles. None may be reached, statically or
 * not, from the hooks the mobile app mounts: `BusypeopleProvider` and the
 * providers of `WorkspaceProviders` (the camera's effects aside).
 */
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const PACKAGES = path.resolve(import.meta.dirname, '../../..');

/** Where the source of an import of these packages is, else null. */
function resolve(specifier: string): null | string {
    const ui = /^@busypeople\/ui\/(.+)$/.exec(specifier)?.[1];
    if (ui !== undefined) {
        const [kind, ...rest] = ui.split('/');
        const name = rest.join('/');
        const base = path.join(PACKAGES, 'ui/src');
        switch (kind) {
            case 'hooks':
                return path.join(
                    base,
                    'hooks',
                    name ? `${name}.tsx` : 'index.tsx',
                );
            case 'lib':
                return path.join(base, 'lib', `${name}.ts`);
            case 'components':
                return path.join(base, 'components/ui', `${name}.tsx`);
            default:
                return null;
        }
    }
    const lib = /^@busypeople\/lib\/(.+)$/.exec(specifier)?.[1];
    return lib === undefined
        ? null
        : path.join(PACKAGES, 'lib/src', `${lib}.ts`);
}

/** The imports of a source, but those of types only (erased). */
function importsOf(source: string): string[] {
    const found: string[] = [];
    const statics =
        /^\s*(import|export)\s+(?!type\s)(?:[^'";]*?\sfrom\s+)?['"]([^'"]+)['"]/gm;
    for (const match of source.matchAll(statics)) found.push(match[2]);
    for (const match of source.matchAll(/import\(\s*['"]([^'"]+)['"]\s*\)/g)) {
        found.push(match[1]);
    }
    return found;
}

/** Every import reached from `entries`, by the file that has it. */
function reached(entries: string[]): Map<string, string[]> {
    const seen = new Map<string, string[]>();
    const queue = entries.map((entry) => resolve(entry) as string);
    while (queue.length) {
        const file = queue.pop() as string;
        if (seen.has(file)) continue;
        const imports = importsOf(readFileSync(file, 'utf8'));
        seen.set(file, imports);
        for (const specifier of imports) {
            const next = resolve(specifier.replace(/\?.*$/, ''));
            if (next && existsSync(next)) queue.push(next);
        }
    }
    return seen;
}

const ENTRIES = [
    '@busypeople/ui/hooks',
    '@busypeople/ui/hooks/calendars/provider',
    '@busypeople/ui/hooks/calls/provider',
    '@busypeople/ui/hooks/chats/provider',
    '@busypeople/ui/hooks/e2ee-backup/provider',
    '@busypeople/ui/hooks/e2ee/provider',
    '@busypeople/ui/hooks/emoji/provider',
    '@busypeople/ui/hooks/guests/use-call',
    '@busypeople/ui/hooks/notifications/provider',
    '@busypeople/ui/hooks/private-chats/provider',
    '@busypeople/ui/hooks/realtime/provider',
    '@busypeople/ui/hooks/references/provider',
    '@busypeople/ui/hooks/work-hours/provider',
    '@busypeople/ui/hooks/workspace-settings/provider',
];

describe('the hooks React Native bundles', () => {
    it('reach no import with a Vite query', () => {
        const graph = reached(ENTRIES);
        const queried = [...graph].flatMap(([file, imports]) =>
            imports
                .filter((specifier) => specifier.includes('?'))
                .map(
                    (specifier) =>
                        `${path.relative(PACKAGES, file)}: ${specifier}`,
                ),
        );
        expect(graph.size).toBeGreaterThan(100);
        expect(queried).toEqual([]);
    });

    it('would see one', () => {
        // The camera's effects, for the web: they have some.
        const graph = reached(['@busypeople/ui/hooks/calls/camera-provider']);
        const queried = [...graph.values()]
            .flat()
            .filter((specifier) => specifier.includes('?url'));
        expect(queried.length).toBeGreaterThan(0);
    });
});
