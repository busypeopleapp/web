// Loads the project's Tailwind design system (its stylesheet, imports and
// theme) and answers, for classes, their canonical forms: off the ESLint
// thread, which waits for the answer (see canonical-classes.js).
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { parentPort } from 'node:worker_threads';

/** As the editor's suggestions: rem values read in px. */
const OPTIONS = { rem: 16 };

/** A package's folder: in the nearest node_modules up from `from`. */
function packageDir(id, from) {
    for (let dir = from; ; dir = path.dirname(dir)) {
        const candidate = path.join(dir, 'node_modules', id);
        if (existsSync(path.join(candidate, 'package.json'))) return candidate;
        if (path.dirname(dir) === dir) throw new Error(`${id} not found`);
    }
}

/** An @import's file: relative, or a package's stylesheet. */
async function resolveCss(id, base) {
    if (id.startsWith('.') || id.startsWith('/')) return path.resolve(base, id);
    const dir = packageDir(id, base);
    const pkg = JSON.parse(
        await readFile(path.join(dir, 'package.json'), 'utf8'),
    );
    const exported = pkg.exports?.['.'];
    const entry =
        pkg.style ??
        (typeof exported === 'object' ? exported.style : undefined) ??
        'index.css';
    return path.resolve(dir, entry);
}

/**
 * The variables a project stylesheet declares outside `@theme` (`:root`…):
 * they win over the theme's in the browser, which Tailwind doesn't know.
 */
function declaredOutsideTheme(css) {
    const outside = css
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/@theme[^{]*\{[^}]*\}/g, '');
    return [...outside.matchAll(/(--[\w-]+)\s*:\s*([^;}]+)/g)].map((m) => [
        m[1],
        m[2].trim(),
    ]);
}

/** The design system of a stylesheet, loaded once, with its overrides. */
const systems = new Map();
function designSystem(stylesheet) {
    if (!systems.has(stylesheet)) {
        systems.set(
            stylesheet,
            (async () => {
                // Tailwind as the stylesheet's package has it.
                const require = createRequire(stylesheet);
                const tw = await import(require.resolve('tailwindcss'));
                const load =
                    tw.__unstable__loadDesignSystem ??
                    tw.default.__unstable__loadDesignSystem;
                // Remote imports (fonts) aren't Tailwind's.
                const css = (await readFile(stylesheet, 'utf8')).replace(
                    /@import\s+url\([^)]*\)\s*;?/g,
                    '',
                );
                /** Values the project gives outside the theme, by variable. */
                const overridden = new Map();
                const note = (text) => {
                    for (const [name, value] of declaredOutsideTheme(text)) {
                        if (!overridden.has(name)) overridden.set(name, new Set());
                        overridden.get(name).add(value);
                    }
                };
                note(css);
                const ds = await load(css, {
                    base: path.dirname(stylesheet),
                    loadModule: async (id) => {
                        throw new Error(`plugins aren't loaded: ${id}`);
                    },
                    loadStylesheet: async (id, base) => {
                        const file = await resolveCss(id, base);
                        const content = await readFile(file, 'utf8');
                        // The project's own, not a package's.
                        if (!file.includes(`${path.sep}node_modules${path.sep}`)) {
                            note(content);
                        }
                        return { base: path.dirname(file), content, path: file };
                    },
                });
                return { ds, overridden };
            })(),
        );
    }
    return systems.get(stylesheet);
}

/** The variables in a CSS text. */
function varsIn(text) {
    return [...text.matchAll(/var\((--[\w-]+)/g)].map((m) => m[1]);
}

/**
 * The CSS variables a class's CSS reads, and those their theme values
 * read in turn (`rounded-lg` → `--radius-lg` → `--radius`).
 */
function variables(ds, theme, candidate) {
    const seen = new Set();
    const queue = varsIn(ds.candidatesToCss([candidate])[0] ?? '');
    while (queue.length) {
        const name = queue.pop();
        if (seen.has(name)) continue;
        seen.add(name);
        const value = theme.get(name);
        if (value) queue.push(...varsIn(value));
    }
    return seen;
}

/**
 * The canonical form of each class, when it differs and is safe. Tailwind
 * compares values with the theme's: a suggestion reading a variable outside
 * the theme, or one the project gives another value outside it (`:root`,
 * the dark theme…), may not look the same: left out.
 */
function canonical({ ds, overridden }, candidates) {
    const theme = new Map(
        [...ds.theme.entries()].map(([key, entry]) => [key, entry.value]),
    );
    /** Given another value than the theme's, somewhere outside it. */
    const differs = (name) =>
        [...(overridden.get(name) ?? [])].some(
            (value) => value !== theme.get(name),
        );
    const out = {};
    for (const candidate of new Set(candidates)) {
        const [suggestion] = ds.canonicalizeCandidates([candidate], OPTIONS);
        if (!suggestion || suggestion === candidate) continue;
        const before = variables(ds, theme, candidate);
        const unsafe = [...variables(ds, theme, suggestion)].some(
            (name) =>
                !before.has(name) && (!theme.has(name) || differs(name)),
        );
        if (!unsafe) out[candidate] = suggestion;
    }
    return out;
}

parentPort.on('message', async ({ candidates, port, shared, stylesheet }) => {
    let result;
    try {
        result = { suggestions: canonical(await designSystem(stylesheet), candidates) };
    } catch (err) {
        result = { error: String(err?.message ?? err) };
    }
    port.postMessage(result);
    Atomics.store(shared, 0, 1);
    Atomics.notify(shared, 0);
});
