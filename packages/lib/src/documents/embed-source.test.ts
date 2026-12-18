import {
    SOURCE_EXAMPLES,
    SOURCE_MAX,
    sourceSchema,
} from '@busypeople/lib/documents/embed-source';

import { describe, expect, it } from 'vitest';

describe('sourceSchema', () => {
    it('takes the examples', () => {
        for (const kind of ['diagram', 'mathBlock', 'mathInline'] as const) {
            expect(
                sourceSchema(kind).safeParse({ source: SOURCE_EXAMPLES[kind] })
                    .success,
            ).toBe(true);
        }
    });

    it('refuses a blank or too long source', () => {
        expect(
            sourceSchema('diagram').safeParse({ source: '  ' }).success,
        ).toBe(false);
        expect(
            sourceSchema('mathInline').safeParse({
                source: 'x'.repeat(SOURCE_MAX.mathInline + 1),
            }).success,
        ).toBe(false);
    });
});
