import { git } from '@busypeople/githooks/git';

import { execFileSync } from 'node:child_process';
import {
    existsSync,
    mkdirSync,
    mkdtempSync,
    readdirSync,
    readFileSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/**
 * The tools of the consumer, at the versions apps/web uses: what an app
 * rendering `@busypeople/app` needs on its own side.
 */
const CONSUMER_TOOLS = {
    dependencies: ['react', 'react-dom', 'react-router'],
    devDependencies: [
        '@tailwindcss/vite',
        '@types/react',
        '@types/react-dom',
        '@vitejs/plugin-react',
        'tailwindcss',
        'vite',
    ],
} as const;

/**
 * Must not be in the consumer's build: where MediaPipe's original code sends
 * usage statistics (see packages/ui/scripts/patch-mediapipe.ts).
 */
const FORBIDDEN_HOST = 'odml.pa.googleapis.com';

/** The consumer's own files: the app's root, rendered with a platform. */
const CONSUMER_FILES: Readonly<Record<string, string>> = {
    'index.html': `<!doctype html>
<html lang="en">
    <body>
        <div id="root"></div>
        <script type="module" src="/src/main.tsx"></script>
    </body>
</html>
`,
    'src/main.tsx': `import '@busypeople/app/styles.css';

import { createRoot } from 'react-dom/client';
import { createBrowserRouter } from 'react-router';

import { AppRoot } from '@busypeople/app/app-root';
import type { IPlatform } from '@busypeople/app/platform/context';
import { parseAppHost } from '@busypeople/lib/domains/hosts';

const APP_DOMAIN = 'example.com';

const platform: IPlatform = {
    appDomain: APP_DOMAIN,
    host: parseAppHost(window.location.hostname, APP_DOMAIN),
    instanceURL: (path = '/') => \`https://admin.\${APP_DOMAIN}\${path}\`,
    kind: 'web',
    leave: (url) => window.location.replace(url),
    notify: () => {},
    openExternal: (url) => window.location.assign(url),
    pageURL: (path) => \`\${window.location.origin}\${path}\`,
    reload: () => window.location.reload(),
    routing: {
        createRouter: (routes) => createBrowserRouter(routes),
        pathname: () => window.location.pathname,
        replacePath: (path) => window.history.replaceState(null, '', path),
    },
    setBadge: () => {},
    version: 'consumer',
    workspaceURL: (slug, path = '/') => \`https://\${slug}.\${APP_DOMAIN}\${path}\`,
};

createRoot(document.getElementById('root')!).render(
    <AppRoot platform={platform} serverURL={\`https://api.\${APP_DOMAIN}\`} />,
);
`,
    'tsconfig.json': `{
    "extends": "@busypeople/tsconfig/react.json",
    "compilerOptions": {
        "noEmit": true,
        "types": ["vite/client"]
    },
    "include": ["src"]
}
`,
    'vite.config.ts': `import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({ plugins: [react(), tailwindcss()] });
`,
};

type Manifest = {
    dependencies?: Record<string, string>;
    devDependencies?: Record<string, string>;
    name: string;
    private?: boolean;
};

/**
 * Packs the published packages, installs them in an app of their own, as
 * from npm, and type-checks and builds it, with no tsconfig `paths` or Vite
 * alias pointing at their sources: catches exports that miss a file, and
 * the dependencies (types, stylesheets) a package needs but only declares
 * for its own development. The build must not hold `FORBIDDEN_HOST` either.
 * Needs `pnpm generate` and the network. Run by the CI's checks.
 */
function main(): void {
    const root = git('rev-parse', '--show-toplevel').trim();
    const dir = mkdtempSync(join(tmpdir(), 'busypeople-consumer-'));
    process.stdout.write(`>> Checking the packed packages in ${dir}\n`);

    const tarballs = pack(root, join(dir, 'packs'));
    const app = join(dir, 'app');
    writeConsumer(root, app, tarballs);

    run(app, 'pnpm', 'install', '--no-frozen-lockfile');
    run(app, 'pnpm', 'exec', 'tsc', '--noEmit', '-p', '.');
    run(app, 'pnpm', 'exec', 'vite', 'build', '--logLevel', 'warn');
    checkBuild(join(app, 'dist'));

    rmSync(dir, { force: true, recursive: true });
    process.stdout.write('>> The packed packages build in a consumer\n');
}

/** Fails when a built file holds `FORBIDDEN_HOST`. */
function checkBuild(dist: string): void {
    const found = readdirSync(dist, { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile())
        .map((entry) => join(entry.parentPath, entry.name))
        .filter((path) => readFileSync(path).includes(FORBIDDEN_HOST));
    if (found.length === 0) {
        return;
    }
    process.stderr.write(found.map((path) => `${path}\n`).join(''));
    process.stderr.write(`>> These built files contact ${FORBIDDEN_HOST}\n`);
    process.exit(1);
}

/** Packs every published package of packages/: name → tarball. */
function pack(root: string, destination: string): Map<string, string> {
    mkdirSync(destination, { recursive: true });
    const tarballs = new Map<string, string>();
    for (const child of readdirSync(join(root, 'packages'))) {
        const dir = join(root, 'packages', child);
        if (!existsSync(join(dir, 'package.json'))) {
            continue;
        }
        const manifest = readManifest(dir);
        if (manifest.private) {
            continue;
        }
        const before = new Set(readdirSync(destination));
        execFileSync('pnpm', ['pack', '--pack-destination', destination], {
            cwd: dir,
            stdio: ['ignore', 'ignore', 'inherit'],
        });
        const tarball = readdirSync(destination).find((f) => !before.has(f));
        if (!tarball) {
            throw new Error(`${manifest.name}: pnpm pack wrote no tarball`);
        }
        tarballs.set(manifest.name, join(destination, tarball));
    }
    return tarballs;
}

/** Writes the consumer: its files, its manifest and its pnpm settings. */
function writeConsumer(
    root: string,
    app: string,
    tarballs: Map<string, string>,
): void {
    const web = readManifest(join(root, 'apps/web'));
    const toolVersion = (name: string): string => {
        const version = web.dependencies?.[name] ?? web.devDependencies?.[name];
        if (!version) {
            throw new Error(`apps/web doesn't depend on ${name}`);
        }
        return version;
    };
    const tools = (names: readonly string[]) =>
        Object.fromEntries(names.map((name) => [name, toolVersion(name)]));
    const tarball = (name: string): string => {
        const path = tarballs.get(name);
        if (!path) {
            throw new Error(`${name} was not packed`);
        }
        return `file:${path}`;
    };

    const manifest = {
        dependencies: {
            '@busypeople/app': tarball('@busypeople/app'),
            '@busypeople/lib': tarball('@busypeople/lib'),
            ...tools(CONSUMER_TOOLS.dependencies),
        },
        devDependencies: {
            '@busypeople/tsconfig': tarball('@busypeople/tsconfig'),
            ...tools(CONSUMER_TOOLS.devDependencies),
            // tsc is TypeScript 7, as in the repository.
            typescript: toolVersion('@typescript/native').replace(
                /^npm:typescript@/,
                '',
            ),
        },
        name: 'consumer',
        private: true,
        type: 'module',
    };
    // The packages depend on each other at the version of the repository:
    // they come from the tarballs too.
    const overrides = [...tarballs.keys()]
        .map((name) => `    '${name}': '${tarball(name)}'\n`)
        .join('');

    mkdirSync(join(app, 'src'), { recursive: true });
    for (const [path, text] of Object.entries(CONSUMER_FILES)) {
        writeFileSync(join(app, path), text);
    }
    writeFileSync(
        join(app, 'package.json'),
        `${JSON.stringify(manifest, null, 4)}\n`,
    );
    writeFileSync(join(app, 'pnpm-workspace.yaml'), `overrides:\n${overrides}`);
}

function readManifest(dir: string): Manifest {
    return JSON.parse(
        readFileSync(join(dir, 'package.json'), 'utf-8'),
    ) as Manifest;
}

/** Runs a command in the consumer; exits with its status when it fails. */
function run(cwd: string, command: string, ...args: string[]): void {
    process.stdout.write(`>> ${command} ${args.join(' ')}\n`);
    try {
        execFileSync(command, args, { cwd, stdio: 'inherit' });
    } catch {
        process.stderr.write(`>> Failed, the consumer is kept in ${cwd}\n`);
        process.exit(1);
    }
}

main();
