import eslintPluginPrettierRecommended from 'eslint-plugin-prettier/recommended';
import globals from 'globals';
import { defineConfig } from 'eslint/config';
import js from '@eslint/js';

import noRelativeImportPaths from 'eslint-plugin-no-relative-import-paths';
import perfectionist from 'eslint-plugin-perfectionist';
import reactHooks from 'eslint-plugin-react-hooks';
import reactHooksAddons from 'eslint-plugin-react-hooks-addons';
import reactPlugin from 'eslint-plugin-react';
import reactRefresh from 'eslint-plugin-react-refresh';
import canonicalClasses from './rules/canonical-classes.js';
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import requireCnClassname from './rules/require-cn-classname.js';
import sortCnClasses from './rules/sort-cn-classes.js';
import tsDocPlugin from 'eslint-plugin-tsdoc';
import tseslint from 'typescript-eslint';
import turbo from 'eslint-plugin-turbo';
import unusedImportsPlugin from 'eslint-plugin-unused-imports';

/**
 * The Tailwind entry stylesheet, whose theme says which classes are
 * canonical: the one next to this package in web's repository, else the
 * `@busypeople/ui` the linted project installed (this package installed from
 * npm). Undefined without either: the rule then checks nothing.
 */
function findTailwindStylesheet() {
    const inRepository = fileURLToPath(
        new URL('../ui/src/styles/styles.css', import.meta.url),
    );
    if (existsSync(inRepository)) return inRepository;
    try {
        return createRequire(path.join(process.cwd(), 'package.json')).resolve(
            '@busypeople/ui/styles.css',
        );
    } catch {
        return undefined;
    }
}

const tailwindStylesheet = findTailwindStylesheet();

const rules = {
    '@typescript-eslint/naming-convention': [
        'error',
        {
            custom: {
                regex: '^I[A-Z]',
                match: true,
            },
            format: ['PascalCase'],
            leadingUnderscore: 'forbid',
            selector: 'interface',
            trailingUnderscore: 'forbid',
        },
    ],
    '@typescript-eslint/no-unused-vars': [
        'error',
        {
            argsIgnorePattern: '^_',
            destructuredArrayIgnorePattern: '^_',
        },
    ],
    'no-console': 'error',
    'no-unused-vars': 'off',
    quotes: ['error', 'single'],
    'perfectionist/sort-array-includes': [
        'error',
        {
            type: 'natural',
        },
    ],
    'perfectionist/sort-classes': [
        'error',
        {
            type: 'natural',
        },
    ],
    'perfectionist/sort-imports': [
        'error',
        {
            type: 'natural',
            newlinesBetween: 1,
            sortSideEffects: true,
            groups: [
                'styles',
                'react',
                ['parent', 'sibling', 'index', 'internal'],
                'busypeople',
                ['builtin', 'external'],
                'unknown',
            ],
            customGroups: [
                {
                    groupName: 'styles',
                    anyOf: [
                        { selector: 'side-effect-style' },
                        { selector: 'style' },
                    ],
                },
                {
                    groupName: 'react',
                    elementNamePattern: ['^react$', '^react-.+'],
                },
                {
                    groupName: 'busypeople',
                    elementNamePattern: '^@busypeople/',
                },
            ],
        },
    ],
    'perfectionist/sort-interfaces': [
        'error',
        {
            type: 'natural',
        },
    ],
    'perfectionist/sort-objects': [
        'error',
        {
            type: 'natural',
        },
    ],
    'no-relative-import-paths/no-relative-import-paths': [
        'error',
        { allowSameFolder: false, rootDir: 'src', prefix: '' },
    ],
    'react-hooks-addons/no-unused-deps': 'error',
    'react-hooks/exhaustive-deps': 'error',
    // Strict rules added in eslint-plugin-react-hooks@7's recommended preset.
    // The codebase deliberately relies on these patterns (setState after async
    // fetch, ref access during render in animation primitives, dynamic
    // useCallback deps), so we opt out of the new defaults rather than
    // refactor every site.
    'react-hooks/refs': 'off',
    'react-hooks/set-state-in-effect': 'off',
    'react-hooks/use-memo': 'off',
    'react-refresh/only-export-components': [
        'error',
        { allowConstantExport: true },
    ],
    'react/jsx-sort-props': [
        'error',
        {
            callbacksLast: true,
            ignoreCase: true,
        },
    ],
    'tsdoc/syntax': 'error',
    'turbo/no-undeclared-env-vars': 'error',
    'unused-imports/no-unused-imports': 'error',
    '@busypeople/require-cn-classname': 'error',
    '@busypeople/sort-cn-classes': 'error',
    '@busypeople/canonical-classes': [
        'error',
        tailwindStylesheet ? { stylesheet: tailwindStylesheet } : {},
    ],
};

export const config = defineConfig([
    {
        ignores: [
            'dist',
            'node_modules',
            'coverage',
            'build',
            'public',
            'out',
            'lib',
            'storybook-static',
        ],
    },

    {
        extends: [js.configs.recommended, ...tseslint.configs.recommended],
        files: ['**/*.{ts,tsx}'],
        linterOptions: {
            reportUnusedDisableDirectives: 'error',
        },
        languageOptions: {
            ecmaVersion: 2020,
            globals: globals.browser,
        },
        plugins: {
            '@busypeople': {
                rules: {
                    'canonical-classes': canonicalClasses,
                    'require-cn-classname': requireCnClassname,
                    'sort-cn-classes': sortCnClasses,
                },
            },
            'no-relative-import-paths': noRelativeImportPaths,
            perfectionist,
            react: reactPlugin,
            'react-hooks': reactHooks,
            'react-hooks-addons': reactHooksAddons,
            'react-refresh': reactRefresh,
            tsdoc: tsDocPlugin,
            turbo,
            'unused-imports': unusedImportsPlugin,
        },
        rules: {
            ...reactHooks.configs.recommended.rules,
            ...rules,
        },
    },

    {
        files: ['**/*.test.{ts,tsx}'],
        rules: {
            '@typescript-eslint/no-unused-expressions': 'off',
        },
    },

    eslintPluginPrettierRecommended,
]);
