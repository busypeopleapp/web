import { git } from '@busypeople/githooks/git';

import { execFileSync } from 'node:child_process';
import {
    existsSync,
    mkdirSync,
    readdirSync,
    readFileSync,
    writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';

/**
 * Licenses the web app may ship. Anything else fails `pnpm license-check`:
 * forbidden or restricted ones (GPL, AGPL, LGPL…) as well as unknown ones.
 * Reciprocal MPL-2.0 is allowed, as on the server. OFL-1.1 covers the
 * fonts the app serves itself (bundled as is, never sold alone).
 */
export const ALLOWED_LICENSES = [
    '0BSD',
    'Apache-2.0',
    'BlueOak-1.0.0',
    'BSD-2-Clause',
    'BSD-3-Clause',
    'CC0-1.0',
    'ISC',
    'MIT',
    'MPL-2.0',
    'OFL-1.1',
    'Unlicense',
    'Zlib',
] as const;

/** Non-SPDX names some packages use, mapped to their SPDX identifier. */
export const LICENSE_ALIASES: Readonly<Record<string, string>> = {
    'MIT/X11': 'MIT',
};

/**
 * Packages whose license field is not a precise SPDX identifier, with the
 * license read from their license file. Review the file again when the
 * version changes: the override only applies to the listed version.
 */
export const LICENSE_OVERRIDES: Readonly<Record<string, string>> = {
    // "BSD" in package.json; LICENSE is the 2-clause text.
    'duck@0.1.12': 'BSD-2-Clause',
    // No license field; its lowercase `license` file is the MIT text. pnpm
    // only finds that file on case-insensitive file systems (macOS), so
    // Linux CI reported it as unknown.
    'khroma@2.1.0': 'MIT',
    // 0BSD (npm registry). Only optional WebAssembly packages use this
    // version, so pnpm doesn't install it and can't read its license.
    'tslib@2.9.1': '0BSD',
};

const LICENSE_TEXTS_DIR = join(import.meta.dirname, 'license-texts');

/**
 * The license texts, in `license-texts/`, of the packages that ship none:
 * their licenses ask for a copy. Taken from the package's README or its
 * repository.
 */
export const LICENSE_TEXTS: Readonly<Record<string, string>> = {
    '@react-three/fiber': 'react-three-fiber.txt',
    'agent-base': 'agent-base.txt',
    fastdom: 'fastdom.txt',
    'https-proxy-agent': 'https-proxy-agent.txt',
    // With the license of the sprintf() it includes.
    jed: 'jed.txt',
    'react-compiler-runtime': 'react.txt',
    'react-remove-scroll-bar': 'react-remove-scroll-bar.txt',
    strictdom: 'strictdom.txt',
};

/**
 * The licenses of what packages include from others and the app ships, in
 * their own folders. Of PDF.js: its character maps, its Foxit fonts and its
 * image decoders (see packages/ui/src/lib/pdf-files.ts). Its Liberation
 * fonts (GPL) are not shipped.
 */
export const INCLUDED_LICENSES: Readonly<Record<string, readonly string[]>> = {
    'pdfjs-dist': [
        'cmaps/LICENSE',
        'standard_fonts/LICENSE_FOXIT',
        'wasm/LICENSE_JBIG2',
        'wasm/LICENSE_OPENJPEG',
        'wasm/LICENSE_PDFJS_JBIG2',
        'wasm/LICENSE_PDFJS_OPENJPEG',
    ],
};

/** The packages shipped modified, and how: Apache-2.0 asks to say so. */
const MODIFICATIONS: Readonly<Record<string, string>> = {
    '@mediapipe/tasks-vision':
        'Modified by BusyPeople: the usage statistics are removed.',
};

/** A production dependency of the web app, as listed by pnpm. */
export interface IPackageLicense {
    license: string;
    name: string;
    paths: string[];
    versions: string[];
}

/** Root of the repository, where pnpm must run. */
function repositoryRoot(): string {
    return git('rev-parse', '--show-toplevel').trim();
}

/**
 * The production dependencies of the web app and its workspace packages.
 * Not the ESLint config's: a tool the web app depends on only to lint, whose
 * plugins are its dependencies so that it installs from npm, and that the
 * app never ships.
 */
export function listPackages(): IPackageLicense[] {
    const out = execFileSync(
        'pnpm',
        [
            '--filter',
            '@busypeople/web...',
            '--filter',
            '!@busypeople/eslint-config',
            'licenses',
            'list',
            '--prod',
            '--json',
        ],
        {
            cwd: repositoryRoot(),
            encoding: 'utf-8',
            maxBuffer: 64 * 1024 * 1024,
        },
    );
    const byLicense = JSON.parse(out) as Record<string, IPackageLicense[]>;
    return Object.values(byLicense)
        .flat()
        .sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Whether an SPDX expression is allowed: one allowed side of an `OR` is
 * enough, every side of an `AND` must be allowed.
 */
export function isAllowed(expression: string): boolean {
    const clean = expression.replace(/[()]/g, ' ').trim();
    if (clean === '') {
        return false;
    }
    return clean.split(/\s+OR\s+/).some((alternative) =>
        alternative
            .split(/\s+AND\s+/)
            .map((id) => id.trim())
            .every((id) =>
                (ALLOWED_LICENSES as readonly string[]).includes(
                    LICENSE_ALIASES[id] ?? id,
                ),
            ),
    );
}

/** The license of a package, after {@link LICENSE_OVERRIDES}. */
export function effectiveLicense(pkg: IPackageLicense): string {
    for (const version of pkg.versions) {
        const override = LICENSE_OVERRIDES[`${pkg.name}@${version}`];
        if (override) {
            return override;
        }
    }
    return pkg.license;
}

/** The packages whose license is not allowed, as `name@versions: license`. */
export function disallowed(packages: IPackageLicense[]): string[] {
    return packages
        .filter((pkg) => !isAllowed(effectiveLicense(pkg)))
        .map(
            (pkg) =>
                `${pkg.name}@${pkg.versions.join(', ')}: ${pkg.license || 'unknown'}`,
        );
}

const LICENSE_FILE = /^(licen[cs]e|copying|notice)(\.|-|$)/i;

/** The license texts of a package: its own files, else `LICENSE_TEXTS`. */
function licenseFiles(pkg: IPackageLicense): string[] {
    const dir = pkg.paths[0];
    const files = existsSync(dir)
        ? readdirSync(dir)
              .filter((file) => LICENSE_FILE.test(file))
              .sort()
              .map((file) => join(dir, file))
        : [];
    const text = LICENSE_TEXTS[pkg.name];
    return files.length === 0 && text ? [join(LICENSE_TEXTS_DIR, text)] : files;
}

/** The packages without a license text to ship, as `name@versions`. */
export function withoutText(packages: IPackageLicense[]): string[] {
    return packages
        .filter((pkg) => licenseFiles(pkg).length === 0)
        .map((pkg) => `${pkg.name}@${pkg.versions.join(', ')}`);
}

/** A shipped package and its licence: `ILicence` of `@busypeople/lib`. */
export interface ILicence {
    licence: string;
    /** What BusyPeople changed in it; empty: nothing. */
    modification: string;
    name: string;
    /** Empty when unknown. */
    source: string;
    /** Empty when it ships none (`withoutText` lists those). */
    text: string;
    version: string;
}

/** The site or repository of a package, from its manifest. */
function packageSource(dir: string): string {
    try {
        const manifest = JSON.parse(
            readFileSync(join(dir, 'package.json'), 'utf-8'),
        ) as { homepage?: string; repository?: string | { url?: string } };
        return (
            manifest.homepage ??
            (typeof manifest.repository === 'string'
                ? manifest.repository
                : (manifest.repository?.url ?? ''))
        );
    } catch {
        // No readable manifest: no source.
        return '';
    }
}

/** Third-party data copied in the sources: no package brings its license. */
interface IBundledData {
    license: string;
    /** Its license, in `license-texts/`. */
    licenseFile: string;
    name: string;
    source: string;
}

/** The third-party data the pages ship, in the web app and the desktop's. */
export const BUNDLED_DATA: IBundledData[] = [
    {
        license: 'Apache-2.0',
        licenseFile: 'mediapipe.txt',
        name: 'MediaPipe models (face detection and selfie segmentation)',
        source: 'https://ai.google.dev/edge/mediapipe/solutions/vision',
    },
    {
        license: 'MIT',
        licenseFile: 'seclists.txt',
        name: 'SecLists (the most common passwords)',
        source: 'https://github.com/danielmiessler/SecLists',
    },
];

const readTexts = (files: string[]) =>
    files.map((file) => readFileSync(file, 'utf-8').trimEnd()).join('\n\n');

/**
 * What an app rendering the pages ships, from npm: its packages (as
 * `pnpm licenses list --prod --json` gives them), then the pages' data. The
 * desktop app adds its Go modules to it.
 */
export function licenceList(
    packages: IPackageLicense[],
    data: IBundledData[] = BUNDLED_DATA,
): ILicence[] {
    return [
        ...packages.map((pkg) => ({
            licence: effectiveLicense(pkg),
            modification: MODIFICATIONS[pkg.name] ?? '',
            name: pkg.name,
            source: packageSource(pkg.paths[0]),
            text: readTexts([
                ...licenseFiles(pkg),
                ...(INCLUDED_LICENSES[pkg.name] ?? []).map((file) =>
                    join(pkg.paths[0], file),
                ),
            ]),
            version: pkg.versions.join(', '),
        })),
        ...data.map(({ license, licenseFile, name, source }) => ({
            licence: license,
            modification: '',
            name,
            source,
            text: readTexts([join(LICENSE_TEXTS_DIR, licenseFile)]),
            version: '',
        })),
    ];
}

function section(licence: ILicence): string {
    const { modification, name, source, text, version } = licence;
    return [
        `## ${name} ${version}`.trimEnd(),
        '',
        `License: ${licence.licence}`,
        ...(source ? [`Source: ${source}`] : []),
        ...(modification ? [modification] : []),
        '',
        ...(text
            ? ['```', text, '```']
            : [
                  'The package ships no license file; it is distributed under the license above.',
              ]),
        '',
    ].join('\n');
}

/** The third-party notice shipped with the web app. */
export function thirdPartyNotice(licences: ILicence[]): string {
    return [
        '# Third-party licenses',
        '',
        'The BusyPeople web app bundles the following packages and data. Each keeps its own license.',
        '',
        ...licences.map(section),
    ].join('\n');
}

function main(): void {
    const [command, out] = process.argv.slice(2);
    const packages = listPackages();
    if (command === 'check') {
        process.stdout.write('>> Checking third-party licenses\n');
        const bad = disallowed(packages);
        const missing = withoutText(packages);
        if (missing.length > 0) {
            process.stderr.write(missing.map((line) => `${line}\n`).join(''));
            process.stderr.write(
                '>> No license text in these packages. Add it to packages/githooks/src/license-texts/,\n' +
                    '   from their README or repository, and to LICENSE_TEXTS (packages/githooks/src/licenses.ts).\n',
            );
            process.exitCode = 1;
        }
        if (bad.length === 0) {
            return;
        }
        process.stderr.write(bad.map((line) => `${line}\n`).join(''));
        process.stderr.write(
            '>> Forbidden, restricted or unknown licenses. Read the license file and add a reviewed\n' +
                '   entry to LICENSE_OVERRIDES (packages/githooks/src/licenses.ts) only if it is allowed.\n',
        );
        process.exit(1);
    }
    if (command === 'json') {
        process.stdout.write(JSON.stringify(licenceList(packages)));
        return;
    }
    if (command === 'save' && out) {
        const path = join(repositoryRoot(), out);
        mkdirSync(dirname(path), { recursive: true });
        const licences = licenceList(packages);
        writeFileSync(path, thirdPartyNotice(licences), 'utf-8');
        // Read by the app's Licenses page.
        writeFileSync(
            join(dirname(path), 'licences.json'),
            JSON.stringify(licences),
            'utf-8',
        );
        process.stdout.write(
            `>> Saved ${packages.length} third-party licenses into ${out} and licences.json\n`,
        );
        return;
    }
    process.stderr.write(
        'usage: licenses check | licenses json | licenses save <path from the repository root>\n',
    );
    process.exit(1);
}

if (import.meta.main) {
    main();
}
