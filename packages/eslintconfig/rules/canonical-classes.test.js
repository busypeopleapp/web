import { RuleTester } from 'eslint';
import { fileURLToPath } from 'node:url';

import rule from './canonical-classes.js';

// The project's own stylesheet: its theme decides what's canonical.
const stylesheet = fileURLToPath(
    new URL('../../ui/src/styles/styles.css', import.meta.url),
);
const options = [{ stylesheet }];

const ruleTester = new RuleTester({
    languageOptions: { ecmaVersion: 2022, sourceType: 'module' },
});

ruleTester.run('canonical-classes', rule, {
    invalid: [
        {
            code: "cn('flex', 'break-words')",
            errors: [{ messageId: 'canonical' }],
            options,
            output: "cn('flex', 'wrap-break-word')",
        },
        {
            // In a condition, and px read as the spacing scale.
            code: "cn(full && 'mt-[16px]')",
            errors: [{ messageId: 'canonical' }],
            options,
            output: "cn(full && 'mt-4')",
        },
        {
            code: "cn(full ? '[&>[data-slot=textarea]]:flex-1' : 'grow')",
            errors: [{ messageId: 'canonical' }],
            options,
            output: "cn(full ? '*:data-[slot=textarea]:flex-1' : 'grow')",
        },
        {
            // The theme's radius, as the page has it: rounded-lg is 10px.
            code: "cn('rounded-[10px]')",
            errors: [{ messageId: 'canonical' }],
            options,
            output: "cn('rounded-lg')",
        },
        {
            // cva's lists too.
            code: "cva(['break-words', 'flex'])",
            errors: [{ messageId: 'canonical' }],
            options,
            output: "cva(['wrap-break-word', 'flex'])",
        },
    ],
    valid: [
        { code: "cn('flex', 'items-center', 'wrap-break-word')", options },
        // No radius is 4px here (rounded-sm is 6px): left as it is.
        { code: "cn('rounded-[4px]')", options },
        // Not classes.
        { code: "label('break-words')", options },
        // No stylesheet given: nothing checked.
        { code: "cn('break-words')" },
    ],
});
