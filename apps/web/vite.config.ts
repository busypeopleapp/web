import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { execFile } from 'node:child_process';
import path from 'path';
import type { Plugin } from 'vite';
import { defineConfig } from 'vite';

/**
 * `/.well-known/busypeople.json`, the app's configuration: where the API
 * is, and the domain whose subdomains are the workspaces. Taken from
 * `BUSYPEOPLE_API_URL` and `BUSYPEOPLE_APP_DOMAIN` when they are set, these
 * defaults otherwise, the API without a trailing slash. Other clients (the
 * command line app) read it too.
 */
function discovery(version: string): string {
    return `${JSON.stringify({
        api_url: (
            process.env.BUSYPEOPLE_API_URL || 'https://api.busypeople.app'
        ).replace(/\/$/, ''),
        app_domain: process.env.BUSYPEOPLE_APP_DOMAIN || 'busypeople.app',
        version,
    })}\n`;
}

/**
 * Serves `/.well-known/busypeople.json` in development, and writes it in
 * the build. Deployed in the image, the container writes it at start
 * instead, from its own environment (see `docker/entrypoint.sh`).
 */
function discoveryFile(version: string): Plugin {
    return {
        configureServer(server) {
            server.middlewares.use(
                '/.well-known/busypeople.json',
                (_req, res) => {
                    res.setHeader('Content-Type', 'application/json');
                    res.setHeader('Cache-Control', 'no-cache');
                    res.setHeader('Access-Control-Allow-Origin', '*');
                    res.end(discovery(version));
                },
            );
        },
        generateBundle() {
            this.emitFile({
                fileName: '.well-known/busypeople.json',
                source: discovery(version),
                type: 'asset',
            });
        },
        name: 'busypeople-discovery',
    };
}

/**
 * Serves `/licences.json`, the licences of what the app ships (the Licenses
 * page), in development. `pnpm build` writes it in `dist` once built
 * (`licenses:save`).
 */
function licencesFile(): Plugin {
    return {
        configureServer(server) {
            server.middlewares.use('/licences.json', (_req, res, next) => {
                const script = path.resolve(
                    import.meta.dirname,
                    '../../packages/githooks/src/licenses.ts',
                );
                execFile(
                    process.execPath,
                    [script, 'json'],
                    { maxBuffer: 64 * 1024 * 1024 },
                    (error, stdout) => {
                        if (error) return next(error);
                        res.setHeader('Content-Type', 'application/json');
                        res.end(stdout);
                    },
                );
            });
        },
        name: 'busypeople-licences',
    };
}

/**
 * The version built: `BUSYPEOPLE_VERSION` (the git tag, set by the CI's
 * build job), else `dev`, for which the client checks nothing (local
 * development: no `/version.json` is served).
 */
function builtVersion(): string {
    const version = process.env.BUSYPEOPLE_VERSION || 'dev';
    // It ends up in the code and in a JSON file.
    if (!/^[A-Za-z0-9._-]+$/.test(version)) {
        throw new Error(
            `BUSYPEOPLE_VERSION must be a version, like v1.2.3; got '${version}'`,
        );
    }
    return version;
}

/**
 * The version, in the page (`<meta name="busypeople-version">`, read by
 * `src/version.ts`) and in `/version.json`, which a new deployment
 * replaces: a client whose version differs from the file's knows it's out
 * of date (see `useUpdateAvailable`). Never in the code: the same code
 * builds the same files whatever its version, so the image of a release can
 * be made from one already built (see `docker/Dockerfile.release`).
 */
function versionFile(version: string): Plugin {
    return {
        generateBundle() {
            this.emitFile({
                fileName: 'version.json',
                source: `${JSON.stringify({ version })}\n`,
                type: 'asset',
            });
        },
        name: 'busypeople-version',
        // The app's page only: the key vault's doesn't read it.
        transformIndexHtml: (_html, { path: page }) =>
            page === '/index.html'
                ? [
                      {
                          attrs: {
                              content: version,
                              name: 'busypeople-version',
                          },
                          injectTo: 'head',
                          tag: 'meta',
                      },
                  ]
                : [],
    };
}

export default defineConfig({
    build: {
        rollupOptions: {
            // The app, and the end-to-end encryption key vault the
            // workspaces embed from the app domain.
            input: {
                main: path.resolve(import.meta.dirname, 'index.html'),
                vault: path.resolve(import.meta.dirname, 'e2ee-vault.html'),
            },
        },
    },
    plugins: [
        react(),
        tailwindcss(),
        discoveryFile(builtVersion()),
        licencesFile(),
        versionFile(builtVersion()),
    ],
    resolve: {
        alias: {
            // Its sources, whose imports of each other are neither all
            // `.tsx` nor all public: its `exports` don't list them.
            '@busypeople/app': path.resolve(
                import.meta.dirname,
                '../../packages/app/src',
            ),
            '@busypeople/web': path.resolve(import.meta.dirname, './src'),
        },
    },
    server: {
        allowedHosts: ['.local.busypeople.app'],
    },
});
