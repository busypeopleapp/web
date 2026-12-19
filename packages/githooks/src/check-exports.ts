import {
    type ExportsMap,
    generateExports,
    type PackageImport,
    packageImports,
    resolveExport,
} from '@busypeople/githooks/exports';
import { git, lines } from '@busypeople/githooks/git';

import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Packages whose exports are generated from their sources (`./*` plus an
 * entry per `.ts` and `index` file), because they import themselves through
 * their own name in every folder.
 */
const GENERATED_EXPORTS = ['packages/app'];

/** The files whose `@busypeople/*` imports must resolve. */
const SOURCE = /\.(ts|tsx|mts|js|mjs|css)$/;
const UNSHIPPED = /\.(test|stories)\.tsx?$/;

type Workspace = {
    dir: string;
    exports: ExportsMap;
    manifest: Record<string, unknown>;
    name: string;
};

/**
 * Checks that every `@busypeople/*` import of the repository resolves
 * through the `exports` of the package it names, to a file that exists, as
 * it does once the packages are installed from npm (where no tsconfig
 * `paths` or Vite alias helps), and that the generated exports are up to
 * date. With `write`, rewrites the generated exports instead. Run by
 * `pnpm lint`; needs `pnpm generate` (the generated files are imported).
 */
function main(): void {
    const write = process.argv[2] === 'write';
    const root = git('rev-parse', '--show-toplevel').trim();
    const files = lines(git('-C', root, 'ls-files'));
    const workspaces = readWorkspaces(root);
    let failed = false;

    for (const dir of GENERATED_EXPORTS) {
        failed = checkGenerated(root, dir, files, workspaces, write) || failed;
    }
    if (write) {
        return;
    }

    process.stdout.write(
        '>> Checking that every @busypeople/* import resolves through its package exports\n',
    );
    const imports = files
        .filter((file) => SOURCE.test(file) && !UNSHIPPED.test(file))
        .flatMap((file) =>
            packageImports(file, readFileSync(join(root, file), 'utf-8')),
        );
    const errors = unresolved(root, imports, workspaces);
    if (errors.length > 0) {
        process.stderr.write(errors.map((error) => `${error}\n`).join(''));
        process.stderr.write(
            ">> Add these files to their package's exports (pnpm check-exports write regenerates @busypeople/app's), or run pnpm generate if they are generated\n",
        );
        failed = true;
    }
    if (failed) {
        process.exit(1);
    }
}

/** The workspace packages with exports, by name. */
function readWorkspaces(root: string): Map<string, Workspace> {
    const workspaces = new Map<string, Workspace>();
    for (const parent of ['apps', 'packages']) {
        for (const child of readdirSync(join(root, parent))) {
            const dir = join(parent, child);
            const path = join(root, dir, 'package.json');
            if (!existsSync(path)) {
                continue;
            }
            const manifest = JSON.parse(readFileSync(path, 'utf-8')) as Record<
                string,
                unknown
            >;
            if (typeof manifest.exports !== 'object' || !manifest.name) {
                continue;
            }
            workspaces.set(manifest.name as string, {
                dir,
                exports: manifest.exports as ExportsMap,
                manifest,
                name: manifest.name as string,
            });
        }
    }
    return workspaces;
}

/**
 * Compares a package's exports with those generated from its sources, or
 * writes them. True when they differ (and weren't written).
 */
function checkGenerated(
    root: string,
    dir: string,
    files: string[],
    workspaces: Map<string, Workspace>,
    write: boolean,
): boolean {
    const workspace = [...workspaces.values()].find((w) => w.dir === dir);
    if (!workspace) {
        throw new Error(`${dir}: no package with exports`);
    }
    const prefix = `${dir}/`;
    const own = files
        .filter((file) => file.startsWith(prefix))
        .map((file) => file.slice(prefix.length));
    // Entries that aren't source files, such as stylesheets, are kept.
    const extra = Object.fromEntries(
        Object.entries(workspace.exports).filter(
            ([, target]) => !/\.tsx?$/.test(target),
        ),
    );
    const expected = generateExports(own, extra);
    if (JSON.stringify(expected) === JSON.stringify(workspace.exports)) {
        return false;
    }
    if (write) {
        workspace.manifest.exports = expected;
        workspace.exports = expected;
        writeFileSync(
            join(root, dir, 'package.json'),
            `${JSON.stringify(workspace.manifest, null, 4)}\n`,
        );
        process.stdout.write(`>> Wrote the exports of ${workspace.name}\n`);
        return false;
    }
    process.stderr.write(
        `>> The exports of ${workspace.name} are out of date: run pnpm check-exports write\n`,
    );
    return true;
}

/** The imports that resolve to no file, as error lines. */
function unresolved(
    root: string,
    imports: PackageImport[],
    workspaces: Map<string, Workspace>,
): string[] {
    const errors: string[] = [];
    for (const { file, name, subpath } of imports) {
        const workspace = workspaces.get(name);
        if (!workspace) {
            continue;
        }
        const target = resolveExport(workspace.exports, subpath);
        const specifier = `${name}${subpath.slice(1)}`;
        if (!target) {
            errors.push(`${file}: ${specifier} is not exported`);
        } else if (!existsSync(join(root, workspace.dir, target))) {
            errors.push(
                `${file}: ${specifier} resolves to ${target}, which doesn't exist`,
            );
        }
    }
    return errors;
}

main();
