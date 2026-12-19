/** A package.json `exports` map: subpath (`.` or `./x`) → file (`./src/x.ts`). */
export type ExportsMap = Readonly<Record<string, string>>;

/** The source files a package's subpaths point at. */
const SOURCE_EXTENSIONS = ['.tsx', '.ts'] as const;

/** Files never shipped, so never exported. */
const UNSHIPPED = /\.(test|stories)\.tsx?$|\.d\.ts$/;

/**
 * Resolves a subpath through an exports map, as Node and the bundlers do: an
 * exact key first, then the `*` pattern with the longest prefix. Returns the
 * file, relative to the package (`./src/x.ts`), or undefined when no key
 * matches.
 */
export function resolveExport(
    exports: ExportsMap,
    subpath: string,
): string | undefined {
    if (Object.hasOwn(exports, subpath)) {
        return exports[subpath];
    }
    let best: { key: string; match: string } | undefined;
    for (const key of Object.keys(exports)) {
        const star = key.indexOf('*');
        if (star === -1) {
            continue;
        }
        const prefix = key.slice(0, star);
        const suffix = key.slice(star + 1);
        if (
            subpath.length < key.length ||
            !subpath.startsWith(prefix) ||
            !subpath.endsWith(suffix)
        ) {
            continue;
        }
        if (best && comparePatterns(best.key, key) <= 0) {
            continue;
        }
        best = {
            key,
            match: subpath.slice(prefix.length, subpath.length - suffix.length),
        };
    }
    return best && exports[best.key].replaceAll('*', best.match);
}

/** Node's PATTERN_KEY_COMPARE: negative when `a` is more specific than `b`. */
function comparePatterns(a: string, b: string): number {
    const aPrefix = a.indexOf('*') + 1;
    const bPrefix = b.indexOf('*') + 1;
    if (aPrefix !== bPrefix) {
        return bPrefix - aPrefix;
    }
    return b.length - a.length;
}

/**
 * The subpath under which a source file is imported: `src/a/b.tsx` is
 * `./a/b`, and `src/a/index.ts` is `./a`. Undefined for a file that isn't a
 * shipped source file.
 */
export function subpathOf(file: string): string | undefined {
    if (!file.startsWith('src/') || UNSHIPPED.test(file)) {
        return undefined;
    }
    const extension = SOURCE_EXTENSIONS.find((ext) => file.endsWith(ext));
    if (!extension) {
        return undefined;
    }
    const path = file
        .slice('src/'.length, -extension.length)
        .replace(/(^|\/)index$/, '');
    return path === '' ? '.' : `./${path}`;
}

/**
 * The exports of a package whose every source file is importable: `./*`
 * for the `.tsx` files, and an entry of its own for every other one (`.ts`
 * files, `index` files). `extra` keeps the entries that aren't source files
 * (stylesheets). The keys are sorted.
 */
export function generateExports(
    files: readonly string[],
    extra: ExportsMap = {},
): Record<string, string> {
    const wildcard: ExportsMap = { './*': './src/*.tsx' };
    const entries: Record<string, string> = { ...extra, ...wildcard };
    for (const file of files) {
        const subpath = subpathOf(file);
        if (!subpath || subpath === '.') {
            continue;
        }
        const target = `./${file}`;
        if (resolveExport(wildcard, subpath) !== target) {
            entries[subpath] = target;
        }
    }
    return Object.fromEntries(
        Object.entries(entries).sort(([a], [b]) => (a < b ? -1 : 1)),
    );
}

/** An import of a workspace package, found in a source file. */
export type PackageImport = {
    /** The importing file, relative to the repository. */
    file: string;
    /** The package's name, `@busypeople/ui`. */
    name: string;
    /** The subpath, `.` or `./x`. */
    subpath: string;
};

const IMPORT =
    /(?:\bfrom|\bimport|@import|\bimport\s*\()\s*\(?\s*['"](@busypeople\/[a-z0-9-]+)(\/[^'"?$]+)?(?:\?[^'"]*)?['"]/g;

/** The `@busypeople/*` imports of a source file's text. */
export function packageImports(file: string, text: string): PackageImport[] {
    return [...text.matchAll(IMPORT)].map(([, name, rest]) => ({
        file,
        name,
        subpath: rest ? `.${rest}` : '.',
    }));
}
