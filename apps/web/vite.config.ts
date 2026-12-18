import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'path';
import type { Plugin } from 'vite';
import { defineConfig } from 'vite';

/** The configuration's keys, by the environment variable overriding each. */
const CONFIG_ENV: Record<string, string> = {
    API_URL: 'BUSYPEOPLE_API_URL',
    APP_DOMAIN: 'BUSYPEOPLE_APP_DOMAIN',
};

/**
 * `/config.js` (`public/config.js`) with the values of the environment
 * variables set, if any: served so in development, written so in the
 * build. Null when none is set (the file as it is).
 */
function configOverride(): null | string {
    const overrides: Record<string, string> = {};
    for (const [key, envVar] of Object.entries(CONFIG_ENV)) {
        const value = process.env[envVar];
        if (value) overrides[key] = value;
    }
    if (Object.keys(overrides).length === 0) return null;
    return `Object.assign(window.__BUSYPEOPLE_CONFIG__, ${JSON.stringify(overrides)});\n`;
}

/**
 * Overrides `window.__BUSYPEOPLE_CONFIG__` values with environment variables
 * when they are set, after the defaults of `public/config.js`. Deployed, the
 * container writes the file instead (see `docker/entrypoint.sh`).
 */
function configEnvOverrides(): Plugin {
    let outDir = 'dist';
    const defaults = () =>
        readFileSync(
            path.resolve(import.meta.dirname, 'public/config.js'),
            'utf8',
        );
    return {
        configResolved(config) {
            outDir = path.resolve(config.root, config.build.outDir);
        },
        configureServer(server) {
            server.middlewares.use('/config.js', (_req, res, next) => {
                const override = configOverride();
                if (!override) return next();
                res.setHeader('Content-Type', 'text/javascript');
                res.end(defaults() + override);
            });
        },
        name: 'busypeople-config-env',
        writeBundle() {
            const override = configOverride();
            if (!override) return;
            writeFileSync(
                path.join(outDir, 'config.js'),
                defaults() + override,
            );
        },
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
 * The version, in the code (`__BUSYPEOPLE_VERSION__`) and in
 * `/version.json`, which a new deployment replaces: a client whose version
 * differs from the file's knows it's out of date (see
 * `useUpdateAvailable`).
 */
function versionFile(version: string): Plugin {
    return {
        config: () => ({
            define: { __BUSYPEOPLE_VERSION__: JSON.stringify(version) },
        }),
        generateBundle() {
            this.emitFile({
                fileName: 'version.json',
                source: `${JSON.stringify({ version })}\n`,
                type: 'asset',
            });
        },
        name: 'busypeople-version',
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
        configEnvOverrides(),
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
