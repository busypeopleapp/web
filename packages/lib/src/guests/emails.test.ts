import { splitEmails } from '@busypeople/lib/guests/emails';

import { describe, expect, it } from 'vitest';

describe('splitEmails', () => {
    it('splits what is typed or pasted, each once', () => {
        expect(
            splitEmails(' Ana@a.example, bo@b.example;\n ana@a.example '),
        ).toEqual(['ana@a.example', 'bo@b.example']);
        expect(splitEmails('  ')).toEqual([]);
    });
});
