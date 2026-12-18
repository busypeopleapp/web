import { extractFromFiles } from '@busypeople/lib/i18n/extract/parse';
import { generatePotByDomain } from '@busypeople/lib/i18n/extract/pot';

import { globSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

interface ICliArgs {
    output: string;
    patterns: string[];
    root: string;
}

function parseArgs(argv: string[]): ICliArgs {
    const args: ICliArgs = {
        output: 'locales',
        patterns: [],
        root: process.cwd(),
    };

    for (let i = 0; i < argv.length; i++) {
        const arg = argv[i];
        if ((arg === '--output' || arg === '-o') && argv[i + 1]) {
            args.output = argv[++i];
        } else if ((arg === '--root' || arg === '-r') && argv[i + 1]) {
            args.root = argv[++i];
        } else if (!arg.startsWith('-')) {
            args.patterns.push(arg);
        }
    }

    if (args.patterns.length === 0) {
        process.stderr.write(
            'Usage: extract [--output|-o <directory>] [--root|-r <dir>] <glob...>\n',
        );
        process.exit(1);
    }

    return args;
}

function main(): void {
    const args = parseArgs(process.argv.slice(2));
    const rootDir = resolve(args.root);
    const outDir = resolve(args.output);

    const files = args.patterns
        .flatMap((pattern) =>
            globSync(pattern, {
                cwd: rootDir,
            }).map((f) => resolve(rootDir, f)),
        )
        .filter(
            (f) =>
                !f.includes('/node_modules/') &&
                (f.endsWith('.ts') || f.endsWith('.tsx')) &&
                !f.endsWith('.test.ts') &&
                !f.endsWith('.test.tsx'),
        );

    if (files.length === 0) {
        process.stderr.write('No matching .ts/.tsx files found.\n');
        process.exit(0);
    }

    const entries = extractFromFiles(files, rootDir);
    const potByDomain = generatePotByDomain(entries);

    mkdirSync(outDir, { recursive: true });

    for (const [domain, pot] of potByDomain) {
        const filePath = join(outDir, `${domain}.pot`);
        writeFileSync(filePath, pot, 'utf-8');
    }

    const fileCount = new Set(
        entries.flatMap((e) => e.references.map((r) => r.file)),
    ).size;
    const domains = [...potByDomain.keys()].sort().join(', ');
    process.stderr.write(
        `Extracted ${entries.length} strings from ${fileCount} files into ${potByDomain.size} domain(s) [${domains}] -> ${outDir}/\n`,
    );
}

main();
