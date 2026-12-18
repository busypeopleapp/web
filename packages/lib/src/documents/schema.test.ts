import { refusedAttributes } from '@busypeople/lib/documents/schema';

import { describe, expect, it } from 'vitest';

describe('refusedAttributes', () => {
    it('takes the agreed attributes and the block id', () => {
        expect(
            refusedAttributes('node', 'callout', [
                'variant',
                'emoji',
                'busypeople.id',
            ]),
        ).toEqual([]);
    });

    it('refuses attributes left out of the schema', () => {
        expect(
            refusedAttributes('node', 'table', [
                'borders',
                'border',
                'busypeople.id',
            ]),
        ).toEqual(['border']);
        expect(refusedAttributes('mark', 'highlight', ['color', 'x'])).toEqual([
            'x',
        ]);
    });

    it('refuses the block id on marks', () => {
        expect(refusedAttributes('mark', 'bold', ['busypeople.id'])).toEqual([
            'busypeople.id',
        ]);
    });

    it('refuses everything on an unknown type', () => {
        expect(refusedAttributes('node', 'figure', ['src'])).toEqual(['src']);
    });
});
