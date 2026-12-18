import {
    isLabelName,
    labelNameLength,
    labelNameProblem,
    sameLabelName,
    suggestLabelName,
} from '@busypeople/lib/labels/names';

import { describe, expect, it } from 'vitest';

describe('label names', () => {
    it('takes letters of any language, digits, - _ and .', () => {
        for (const name of [
            'high',
            'next-week',
            'v1.2',
            'a_b',
            'été',
            '日本',
            '9',
        ]) {
            expect(isLabelName(name)).toBe(true);
        }
    });

    it('takes combining marks after the first character', () => {
        expect(isLabelName('हिंदी')).toBe(true);
        expect(isLabelName('ภาษาไทย')).toBe(true);
        // One NFC can't fold into its letter.
        expect(isLabelName('q\u0307')).toBe(true);
        expect(labelNameProblem('\u0301a')).toBe('start');
    });

    it('says what is wrong', () => {
        expect(labelNameProblem('  ')).toBe('empty');
        expect(labelNameProblem('a b')).toBe('char');
        expect(labelNameProblem('a::b')).toBe('char');
        expect(labelNameProblem('a*')).toBe('char');
        expect(labelNameProblem('-a')).toBe('start');
        expect(labelNameProblem('a'.repeat(16))).toBeNull();
        expect(labelNameProblem('a'.repeat(17))).toBe('too-long');
        expect(labelNameProblem('abcde', { short: true })).toBeNull();
        expect(labelNameProblem('abcdef', { short: true })).toBe('too-long');
    });

    it('counts characters, trims and normalizes', () => {
        expect(labelNameLength(' 日本 ')).toBe(2);
        expect(labelNameProblem('é'.repeat(16))).toBeNull();
        expect(sameLabelName('High', ' high ')).toBe(true);
        expect(sameLabelName('é', 'é')).toBe(true);
    });

    it('suggests - for spaces', () => {
        expect(suggestLabelName('next week')).toBe('next-week');
    });
});
