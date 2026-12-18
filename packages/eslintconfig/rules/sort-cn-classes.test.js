import { RuleTester } from 'eslint';

import rule from './sort-cn-classes.js';

const ruleTester = new RuleTester({
    languageOptions: {
        ecmaVersion: 2020,
        sourceType: 'module',
    },
});

ruleTester.run('sort-cn-classes', rule, {
    valid: [
        // Below threshold: 3 classes or fewer are allowed in any format
        { code: "cn('c', 'b', 'a')" },
        { code: "cn('a b c')" },
        { code: "cn('c', 'b', className)" },
        { code: 'cn(className)' },
        { code: 'cn()' },

        // At threshold: 4+ classes, sorted, one per string, no non-string args
        { code: "cn('a', 'b', 'c', 'd')" },
        { code: "cn('alpha', 'beta', 'delta', 'gamma')" },

        // 4+ classes sorted with blank line before non-string arg
        {
            code: `cn(
    'a',
    'b',
    'c',
    'd',

    className,
)`,
        },

        // Classes with special characters, sorted, no non-string args
        {
            code: `cn("[&_svg:not([class*='size-'])]:size-4", 'flex', 'gap-2', 'items-center')`,
        },
    ],

    invalid: [
        // 4 classes unsorted, no non-string args
        {
            code: "cn('d', 'c', 'b', 'a')",
            errors: [{ messageId: 'sort' }],
            output: `cn(
    'a',
    'b',
    'c',
    'd',
)`,
        },

        // 4 classes in one string
        {
            code: "cn('d c b a')",
            errors: [{ messageId: 'sort' }],
            output: `cn(
    'a',
    'b',
    'c',
    'd',
)`,
        },

        // Multi-class string, mixed with singles, total >= 4
        {
            code: "cn('a', 'b c', 'd')",
            errors: [{ messageId: 'sort' }],
            output: `cn(
    'a',
    'b',
    'c',
    'd',
)`,
        },

        // Non-string arg not at end — moved after blank line
        {
            code: "cn('a', className, 'b', 'c', 'd')",
            errors: [{ messageId: 'sort' }],
            output: `cn(
    'a',
    'b',
    'c',
    'd',

    className,
)`,
        },

        // Non-string arg at end but unsorted — blank line inserted
        {
            code: "cn('d', 'c', 'b', 'a', className)",
            errors: [{ messageId: 'sort' }],
            output: `cn(
    'a',
    'b',
    'c',
    'd',

    className,
)`,
        },

        // Missing blank line before non-string arg (sorted but no gap)
        {
            code: `cn(
    'a',
    'b',
    'c',
    'd',
    className,
)`,
            errors: [{ messageId: 'sort' }],
            output: `cn(
    'a',
    'b',
    'c',
    'd',

    className,
)`,
        },

        // Multi-class string with non-string arg
        {
            code: "cn('flex items-center gap-2 relative', className)",
            errors: [{ messageId: 'sort' }],
            output: `cn(
    'flex',
    'gap-2',
    'items-center',
    'relative',

    className,
)`,
        },

        // Classes with single quotes get double-quoted
        {
            code: `cn('z-50', 'flex', 'gap-2', "[&_svg:not([class*='size-'])]:size-4")`,
            errors: [{ messageId: 'sort' }],
            output: `cn(
    "[&_svg:not([class*='size-'])]:size-4",
    'flex',
    'gap-2',
    'z-50',
)`,
        },

        // Conditional expression preserved as non-string after blank line
        {
            code: "cn('d', 'c', 'b', 'a', isActive && 'bg-blue')",
            errors: [{ messageId: 'sort' }],
            output: `cn(
    'a',
    'b',
    'c',
    'd',

    isActive && 'bg-blue',
)`,
        },
    ],
});

console.log('All tests passed.');
