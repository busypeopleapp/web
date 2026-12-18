import { execSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join, parse, resolve } from 'node:path';

export function ensureMsginit(): void {
    try {
        execSync('msginit --version', { stdio: 'ignore' });
    } catch {
        throw new Error(
            'msginit is not available. Install gettext tools first.',
        );
    }
}

export function parseLocaleCode(code: string): {
    country: string;
    language: string;
} {
    const parts = code.split('_');
    if (parts.length !== 2 || parts[0].length !== 2 || parts[1].length !== 2) {
        throw new Error(
            `Invalid locale code "${code}". Expected format: ll_CC (e.g. fr_FR)`,
        );
    }
    return { country: parts[1], language: parts[0] };
}

export function createPoFiles(
    code: string,
    localePoDir: string,
    localesDir: string,
): void {
    const potFiles = readdirSync(localesDir).filter((f) => f.endsWith('.pot'));

    if (potFiles.length === 0) {
        process.stderr.write(
            'Warning: no .pot files found in locales/. Run update-po first.\n',
        );
        return;
    }

    for (const potFile of potFiles) {
        const potPath = join(localesDir, potFile);
        const poFile = parse(potFile).name + '.po';
        const poPath = join(localePoDir, poFile);

        execSync(
            `msginit --input="${potPath}" --output-file="${poPath}" --locale="${code}.UTF-8" --no-translator`,
            { stdio: 'inherit' },
        );
    }
}

export function createLocaleModule(
    code: string,
    language: string,
    country: string,
    srcDir: string,
): void {
    const content = `import defaultValue from '@busypeople/locales/en_US';

import messages from '@busypeople/locales/generated/${code}';
import type { ILocale } from '@busypeople/locales/types/locale';

const locale: ILocale = {
    ...defaultValue,
    code: '${code}',
    country: '${country}',
    language: '${language}',
    localizedName: '${code}',
    messages,
    name: '${code}',
};

export default locale;
`;

    writeFileSync(join(srcDir, `${code}.ts`), content, 'utf-8');
}

export function createLocale(
    code: string,
    localesDir: string,
    srcDir: string,
): void {
    const { country, language } = parseLocaleCode(code);

    ensureMsginit();

    const localePoDir = join(localesDir, code);
    if (existsSync(localePoDir)) {
        throw new Error(`Locale directory already exists: ${localePoDir}`);
    }
    mkdirSync(localePoDir);

    createPoFiles(code, localePoDir, localesDir);

    const modulePath = join(srcDir, `${code}.ts`);
    if (existsSync(modulePath)) {
        throw new Error(`Locale module already exists: ${modulePath}`);
    }

    createLocaleModule(code, language, country, srcDir);

    process.stderr.write(`Created locale ${code}:\n`);
    process.stderr.write(`  .po files: ${localePoDir}/\n`);
    process.stderr.write(`  module:    ${modulePath}\n`);
    process.stderr.write(
        'Run `pnpm --filter @busypeople/locales compile` to build its messages.\n',
    );
}

function main(): void {
    const code = process.argv[2];
    if (!code) {
        process.stderr.write(
            'Usage: create <locale_code> (e.g. create fr_FR)\n',
        );
        process.exit(1);
    }

    const root = resolve(import.meta.dirname, '..', '..');
    const localesDir = join(root, 'locales');
    const srcDir = join(root, 'src');

    try {
        createLocale(code, localesDir, srcDir);
    } catch (err) {
        process.stderr.write(
            `Error: ${err instanceof Error ? err.message : err}\n`,
        );
        process.exit(1);
    }
}

if (process.argv[1]?.endsWith('/create.ts')) {
    main();
}
