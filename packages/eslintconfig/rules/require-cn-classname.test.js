import { RuleTester } from 'eslint';

import rule from './require-cn-classname.js';

const ruleTester = new RuleTester({
    languageOptions: {
        ecmaVersion: 2020,
        parserOptions: {
            ecmaFeatures: { jsx: true },
        },
        sourceType: 'module',
    },
});

ruleTester.run('require-cn-classname', rule, {
    valid: [
        // Single class — no cn() needed
        { code: '<div className="single" />' },
        { code: "<div className={'single'} />" },
        { code: '<div className={`single`} />' },

        // Already using cn()
        { code: "<div className={cn('a', 'b')} />" },

        // Dynamic value — can't check
        { code: '<div className={styles.foo} />' },
        { code: '<div className={getClass()} />' },

        // Template literal with expressions — skip
        { code: '<div className={`foo ${bar}`} />' },

        // No value
        { code: '<div className />' },

        // Empty string
        { code: '<div className="" />' },
        { code: "<div className={''} />" },

        // Has cn import already
        { code: "import { cn } from '@busypeople/ui/lib/utils';\n<div className={cn('a', 'b')} />" },
    ],

    invalid: [
        // JSX string literal with two classes — adds import
        {
            code: '<div className="a b" />',
            errors: [{ messageId: 'requireCn' }],
            output: "import { cn } from '@busypeople/ui/lib/utils';\n\n<div className={cn('a', 'b')} />",
        },

        // Expression container with string literal — adds import
        {
            code: "<div className={'a b'} />",
            errors: [{ messageId: 'requireCn' }],
            output: "import { cn } from '@busypeople/ui/lib/utils';\n\n<div className={cn('a', 'b')} />",
        },

        // Template literal without expressions — adds import
        {
            code: '<div className={`a b`} />',
            errors: [{ messageId: 'requireCn' }],
            output: "import { cn } from '@busypeople/ui/lib/utils';\n\n<div className={cn('a', 'b')} />",
        },

        // Three classes — adds import
        {
            code: '<div className="flex items-center gap-2" />',
            errors: [{ messageId: 'requireCn' }],
            output: "import { cn } from '@busypeople/ui/lib/utils';\n\n<div className={cn('flex', 'items-center', 'gap-2')} />",
        },

        // Classes with single quotes get double-quoted — adds import
        {
            code: `<div className="[&_svg:not([class*='size-'])]:size-4 flex" />`,
            errors: [{ messageId: 'requireCn' }],
            output: `import { cn } from '@busypeople/ui/lib/utils';\n\n<div className={cn("[&_svg:not([class*='size-'])]:size-4", 'flex')} />`,
        },

        // Already has import — does not duplicate
        {
            code: "import { cn } from '@busypeople/ui/lib/utils';\n<div className=\"a b\" />",
            errors: [{ messageId: 'requireCn' }],
            output: "import { cn } from '@busypeople/ui/lib/utils';\n<div className={cn('a', 'b')} />",
        },

        // Has other imports — inserts after last import
        {
            code: "import React from 'react';\n<div className=\"a b\" />",
            errors: [{ messageId: 'requireCn' }],
            output: "import React from 'react';\nimport { cn } from '@busypeople/ui/lib/utils';\n\n<div className={cn('a', 'b')} />",
        },
    ],
});

console.log('All tests passed.');
