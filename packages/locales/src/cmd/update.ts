import { execSync } from 'node:child_process';
import { readdirSync, statSync, unlinkSync } from 'node:fs';
import { join, parse, resolve } from 'node:path';

export function ensureMsgmerge(): void {
    try {
        execSync('msgmerge --version', { stdio: 'ignore' });
    } catch {
        throw new Error(
            'msgmerge is not available. Install gettext tools first.',
        );
    }
}

export function ensureMsginit(): void {
    try {
        execSync('msginit --version', { stdio: 'ignore' });
    } catch {
        throw new Error(
            'msginit is not available. Install gettext tools first.',
        );
    }
}

/**
 * The language of the source texts (the msgids): its catalogs stay empty,
 * so its messages are the source texts themselves.
 */
export const SOURCE_LOCALE = 'en_US';

/**
 * Cleans a catalog after a merge or a creation. `msgmerge` still marks
 * some entries fuzzy (a text turned plural, for example) and those would
 * show as translations: they are emptied, to be translated for real. The
 * source locale's catalog is emptied altogether (`msginit` fills English
 * catalogs with the source texts).
 */
export function cleanPoFile(code: string, poPath: string): void {
    execSync(
        `msgattrib --clear-fuzzy --empty --output-file="${poPath}" "${poPath}"`,
        { stdio: 'inherit' },
    );
    if (code === SOURCE_LOCALE) {
        execSync(
            `msgfilter --keep-header --input="${poPath}" --output-file="${poPath}" true`,
            { stdio: 'inherit' },
        );
    }
}

export function getLocales(localesDir: string): string[] {
    return readdirSync(localesDir)
        .filter((entry) => {
            const full = join(localesDir, entry);
            return statSync(full).isDirectory();
        })
        .sort();
}

export function updatePoFiles(
    code: string,
    localesDir: string,
): { created: number; merged: number; removed: number } {
    const localePoDir = join(localesDir, code);

    const potDomains = new Set(
        readdirSync(localesDir)
            .filter((f) => f.endsWith('.pot'))
            .map((f) => parse(f).name),
    );

    const poDomains = new Set(
        readdirSync(localePoDir)
            .filter((f) => f.endsWith('.po'))
            .map((f) => parse(f).name),
    );

    let created = 0;
    let merged = 0;
    let removed = 0;

    for (const domain of [...potDomains].sort()) {
        const potPath = join(localesDir, `${domain}.pot`);
        const poPath = join(localePoDir, `${domain}.po`);

        if (poDomains.has(domain)) {
            execSync(
                `msgmerge --update --backup=none --no-fuzzy-matching "${poPath}" "${potPath}"`,
                { stdio: 'inherit' },
            );
            merged++;
        } else {
            execSync(
                `msginit --input="${potPath}" --output-file="${poPath}" --locale="${code}.UTF-8" --no-translator`,
                { stdio: 'inherit' },
            );
            created++;
        }
        cleanPoFile(code, poPath);
    }

    for (const domain of [...poDomains].sort()) {
        if (!potDomains.has(domain)) {
            unlinkSync(join(localePoDir, `${domain}.po`));
            removed++;
        }
    }

    return { created, merged, removed };
}

export function updateLocales(localesDir: string): void {
    ensureMsgmerge();
    ensureMsginit();

    const locales = getLocales(localesDir);
    if (locales.length === 0) {
        process.stderr.write(
            'No locale directories found. Run create-locale first.\n',
        );
        return;
    }

    let totalCreated = 0;
    let totalMerged = 0;
    let totalRemoved = 0;
    for (const code of locales) {
        const { created, merged, removed } = updatePoFiles(code, localesDir);
        totalCreated += created;
        totalMerged += merged;
        totalRemoved += removed;
    }

    process.stderr.write(
        `Updated ${locales.length} locale(s): ${totalMerged} merged, ${totalCreated} created, ${totalRemoved} removed.\n`,
    );
}

function main(): void {
    const root = resolve(import.meta.dirname, '..', '..');
    const localesDir = join(root, 'locales');

    try {
        updateLocales(localesDir);
    } catch (err) {
        process.stderr.write(
            `Error: ${err instanceof Error ? err.message : err}\n`,
        );
        process.exit(1);
    }
}

if (process.argv[1]?.endsWith('/update.ts')) {
    main();
}
