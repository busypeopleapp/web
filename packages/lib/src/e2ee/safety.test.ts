import {
    safetyCode,
    safetyGroups,
    safetyText,
    sameSafetyCode,
} from '@busypeople/lib/e2ee/safety';

import { describe, it } from 'vitest';

const A = '01900000-0000-7000-8000-0000000000a1';
const B = '01900000-0000-7000-8000-0000000000b1';
const keyA = Uint8Array.from({ length: 32 }, (_, j) => j);
const keyB = Uint8Array.from({ length: 32 }, (_, j) => 32 + j);

describe('safety codes', () => {
    it('matches the server vector', ({ expect }) => {
        expect(safetyCode(A, keyA, B, keyB)).toBe(
            '126101023978626566296044720845376434733241188676348447123119',
        );
    });

    it('is the same for both parties', ({ expect }) => {
        expect(safetyCode(B, keyB, A, keyA)).toBe(safetyCode(A, keyA, B, keyB));
    });

    it('changes with a key', ({ expect }) => {
        const other = Uint8Array.from({ length: 32 }, (_, j) => 64 + j);
        expect(safetyCode(A, keyA, B, other)).not.toBe(
            safetyCode(A, keyA, B, keyB),
        );
    });

    it('reads in groups of 5', ({ expect }) => {
        expect(safetyGroups('1234567890')).toEqual(['12345', '67890']);
    });

    it('copies a code in its groups, four a line', ({ expect }) => {
        const code = '1'.repeat(20) + '2'.repeat(20);
        expect(safetyText(code)).toBe(
            '11111 11111 11111 11111\n22222 22222 22222 22222',
        );
    });

    it('recognizes a pasted code, whatever its spacing', ({ expect }) => {
        const code = '0879537309107699922075636';
        expect(sameSafetyCode(code, '08795 37309 10769\n99220 75636')).toBe(
            true,
        );
        expect(sameSafetyCode(code, '08795 37309 10769 99220 75637')).toBe(
            false,
        );
        expect(sameSafetyCode(code, '  ')).toBe(false);
    });
});
