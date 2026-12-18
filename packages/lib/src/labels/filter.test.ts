import {
    addLabelFilterTerm,
    chipsLabelFilter,
    codePointOffset,
    type ILabelTerm,
    labelFilterChips,
    labelFilterChipsOf,
    labelFilterCompletion,
    LabelFilterError,
    labelFilterTokens,
    matchLabelFilter,
    parseLabelFilter,
    printLabelFilter,
    stringIndex,
    toggleFacetUnset,
    toggleFacetValue,
} from '@busypeople/lib/labels/filter';

import { describe, expect, it } from 'vitest';

const term = (
    category: string,
    op: ILabelTerm['op'],
    values: string[] = [],
): ILabelTerm => ({ category, kind: 'term', op, values });

/** The error an expression throws. */
function failure(text: string): LabelFilterError {
    try {
        parseLabelFilter(text);
    } catch (err) {
        if (err instanceof LabelFilterError) return err;
        throw err;
    }
    throw new Error(`no error for ${text}`);
}

describe('parseLabelFilter', () => {
    it('reads every term', () => {
        expect(parseLabelFilter('priority::high')).toEqual(
            term('priority', 'is', ['high']),
        );
        expect(parseLabelFilter('a::*')).toEqual(term('a', 'set'));
        expect(parseLabelFilter('a::!*')).toEqual(term('a', 'unset'));
        expect(parseLabelFilter('a::[v1, v2]')).toEqual(
            term('a', 'any', ['v1', 'v2']),
        );
        expect(parseLabelFilter('a :: ! [ v1 ,v2 ]')).toEqual(
            term('a', 'none', ['v1', 'v2']),
        );
    });

    it('reads names with combining marks', () => {
        expect(parseLabelFilter('भाषा::हिंदी')).toEqual(
            term('भाषा', 'is', ['हिंदी']),
        );
    });

    it('is blank: no filter', () => {
        expect(parseLabelFilter('  ')).toBeNull();
    });

    it('binds not, then and, then or', () => {
        expect(parseLabelFilter('a::x or b::y and not c::z')).toEqual({
            items: [
                term('a', 'is', ['x']),
                {
                    items: [
                        term('b', 'is', ['y']),
                        { item: term('c', 'is', ['z']), kind: 'not' },
                    ],
                    kind: 'and',
                },
            ],
            kind: 'or',
        });
        expect(
            parseLabelFilter(
                'category1::!* AND (category2::![v1, v2] Or category3::[v3, v4])',
            ),
        ).toEqual({
            items: [
                term('category1', 'unset'),
                {
                    items: [
                        term('category2', 'none', ['v1', 'v2']),
                        term('category3', 'any', ['v3', 'v4']),
                    ],
                    kind: 'or',
                },
            ],
            kind: 'and',
        });
    });

    it('takes operator words as names before ::, and values as names', () => {
        expect(parseLabelFilter('not::x')).toEqual(term('not', 'is', ['x']));
        expect(parseLabelFilter('status::set and or::and')).toEqual({
            items: [term('status', 'is', ['set']), term('or', 'is', ['and'])],
            kind: 'and',
        });
    });

    it('says where it fails', () => {
        expect(failure('a::')).toMatchObject({ code: 'end', start: 3 });
        expect(failure('a::x b::y')).toMatchObject({
            code: 'unexpected',
            start: 5,
        });
        expect(failure('a::x &')).toMatchObject({
            code: 'unexpected',
            start: 5,
        });
        expect(failure('a::[]')).toMatchObject({ code: 'list' });
        expect(failure('-a::x')).toMatchObject({
            code: 'name',
            problem: 'start',
            start: 0,
        });
        expect(failure(`a::${'b'.repeat(17)}`)).toMatchObject({
            code: 'name',
            problem: 'too-long',
        });
        expect(failure('(a::x')).toMatchObject({ code: 'end' });
    });

    it('reads the text NFC-normalized, its length in code points', () => {
        // A decomposed é reads as the composed one.
        expect(parseLabelFilter('cate\u0301gorie::x')).toEqual(
            term('catégorie', 'is', ['x']),
        );
        // 1000 code points, two UTF-16 units each: within the limit.
        // Letters beyond the BMP are letters, counted once each.
        expect(parseLabelFilter(`a::${'𝒜'.repeat(16)}`)).toEqual(
            term('a', 'is', ['𝒜'.repeat(16)]),
        );
        expect(failure(`a::${'𝒜'.repeat(17)}`)).toMatchObject({
            code: 'name',
            problem: 'too-long',
        });
        expect(failure('𝒜'.repeat(1000)).code).not.toBe('too-long');
        expect(failure('𝒜'.repeat(1001)).code).toBe('too-long');
    });

    it('converts offsets to and from code points', () => {
        const text = '𝒜::x &';
        expect(codePointOffset(text, 6)).toBe(5);
        expect(stringIndex(text, 5)).toBe(6);
        expect(stringIndex(text, 99)).toBe(text.length);
    });

    it('keeps to its limits', () => {
        expect(failure('a'.repeat(1001)).code).toBe('too-long');
        const values = Array.from({ length: 51 }, (_, i) => `v${i}`);
        expect(failure(`a::[${values.join(',')}]`).code).toBe('list');
        const terms = Array.from({ length: 51 }, (_, i) => `a::v${i}`);
        expect(failure(terms.join(' or ')).code).toBe('too-complex');
        expect(
            parseLabelFilter(`a::[${values.slice(0, 50).join(',')}]`),
        ).not.toBeNull();
        expect(failure(`${'('.repeat(11)}a::x${')'.repeat(11)}`).code).toBe(
            'too-deep',
        );
        expect(
            parseLabelFilter(`${'('.repeat(10)}a::x${')'.repeat(10)}`),
        ).toEqual(term('a', 'is', ['x']));
    });
});

describe('printLabelFilter', () => {
    it('writes it back with only the parentheses needed', () => {
        for (const text of [
            'a::x',
            'a::*',
            'a::!*',
            'a::[x, y]',
            'a::![x]',
            'a::x or b::y and not c::z',
            '(a::x or b::y) and c::z',
            'not (a::x and b::y)',
            'not not a::x',
            'category1::!* and (category2::![v1, v2] or category3::[v3, v4])',
        ]) {
            expect(printLabelFilter(parseLabelFilter(text))).toBe(text);
        }
        expect(printLabelFilter(parseLabelFilter('((a::x))  AND b::y'))).toBe(
            'a::x and b::y',
        );
        expect(printLabelFilter(null)).toBe('');
    });
});

describe('builder', () => {
    it('turns a plain and of terms into chips, and back', () => {
        const filter = parseLabelFilter('a::x and b::[y, z] and c::!*');
        const chips = labelFilterChips(filter);
        expect(chips).toEqual([
            term('a', 'is', ['x']),
            term('b', 'any', ['y', 'z']),
            term('c', 'unset'),
        ]);
        expect(printLabelFilter(chipsLabelFilter(chips!))).toBe(
            'a::x and b::[y, z] and c::!*',
        );
        expect(labelFilterChips(null)).toEqual([]);
    });

    it('reads chips from text, null when it can\u2019t', () => {
        expect(labelFilterChipsOf('a::x and b::*')).toEqual([
            term('a', 'is', ['x']),
            term('b', 'set'),
        ]);
        expect(labelFilterChipsOf('')).toEqual([]);
        expect(labelFilterChipsOf('a::x or b::*')).toBeNull();
        expect(labelFilterChipsOf('a::')).toBeNull();
    });

    it('leaves to text what chips cannot say', () => {
        expect(labelFilterChips(parseLabelFilter('a::x or b::y'))).toBeNull();
        expect(labelFilterChips(parseLabelFilter('not a::x'))).toBeNull();
    });

    it('leaves out chips still being filled', () => {
        expect(chipsLabelFilter([term('a', 'any'), term('b', 'set')])).toEqual(
            term('b', 'set'),
        );
        expect(chipsLabelFilter([term('a', 'is')])).toBeNull();
    });
});

describe('matchLabelFilter', () => {
    const labels = [
        { category: { name: 'area' }, value: { name: 'api' } },
        { category: { name: 'area' }, value: { name: 'web' } },
        { category: { name: 'priority' }, value: { name: 'High' } },
    ];
    const match = (text: string) =>
        matchLabelFilter(parseLabelFilter(text), labels);

    it('matches every term', () => {
        expect(match('')).toBe(true);
        expect(match('priority::high')).toBe(true);
        expect(match('priority::low')).toBe(false);
        expect(match('area::[docs, web]')).toBe(true);
        expect(match('area::*')).toBe(true);
        expect(match('status::*')).toBe(false);
        expect(match('status::!*')).toBe(true);
        expect(match('area::!*')).toBe(false);
    });

    it('reads "none of" as set, without any of them', () => {
        // One of its values is listed: no match, as the plan says.
        expect(match('area::![web]')).toBe(false);
        expect(match('area::![docs]')).toBe(true);
        // Unset: no match either.
        expect(match('status::![x]')).toBe(false);
    });

    it('combines with not, and, or', () => {
        expect(match('not priority::low and area::api')).toBe(true);
        expect(match('priority::low or area::web')).toBe(true);
        expect(match('not (area::api or area::web)')).toBe(false);
    });
});

describe('addLabelFilterTerm', () => {
    it('adds a clicked label as a chip, once', () => {
        expect(addLabelFilterTerm('', 'area', 'api')).toBe('area::api');
        expect(addLabelFilterTerm('priority::high', 'area', 'api')).toBe(
            'priority::high and area::api',
        );
        expect(addLabelFilterTerm('area::API', 'area', 'api')).toBe(
            'area::API',
        );
    });

    it('wraps a filter chips can\u2019t say', () => {
        expect(addLabelFilterTerm('a::x or b::y', 'area', 'api')).toBe(
            '(a::x or b::y) and area::api',
        );
    });
});

describe('facets', () => {
    it('adds a value to its category’s "is any of" chip', () => {
        let chips = toggleFacetValue([], 'area', 'api');
        expect(chips).toEqual([term('area', 'any', ['api'])]);
        chips = toggleFacetValue(chips, 'Area', 'web');
        expect(chips).toEqual([term('area', 'any', ['api', 'web'])]);
        chips = toggleFacetValue(chips, 'area', 'API');
        expect(chips).toEqual([term('area', 'any', ['web'])]);
        expect(toggleFacetValue(chips, 'area', 'web')).toEqual([]);
        // An "is" chip widens.
        expect(
            toggleFacetValue([term('area', 'is', ['api'])], 'area', 'web'),
        ).toEqual([term('area', 'any', ['api', 'web'])]);
    });

    it('toggles "not set"', () => {
        const chips = toggleFacetUnset([], 'area');
        expect(chips).toEqual([term('area', 'unset')]);
        expect(toggleFacetUnset(chips, 'area')).toEqual([]);
    });
});

describe('labelFilterTokens', () => {
    it('tells categories, values, keywords and operators apart', () => {
        const kinds = labelFilterTokens('a::x and not (b::[y, z] or c::!*) &')
            .filter((t) => t.kind !== 'space')
            .map((t) => `${t.kind}:${t.text}`);
        expect(kinds).toEqual([
            'category:a',
            'operator:::',
            'value:x',
            'keyword:and',
            'keyword:not',
            'paren:(',
            'category:b',
            'operator:::',
            'operator:[',
            'value:y',
            'operator:,',
            'value:z',
            'operator:]',
            'keyword:or',
            'category:c',
            'operator:::',
            'operator:!',
            'operator:*',
            'paren:)',
            'error:&',
        ]);
    });

    it('covers the whole text', () => {
        const text = ' a::x  and b';
        expect(
            labelFilterTokens(text)
                .map((t) => t.text)
                .join(''),
        ).toBe(text);
    });
});

describe('labelFilterCompletion', () => {
    it('offers categories where a term starts', () => {
        expect(labelFilterCompletion('', 0)).toEqual({
            from: 0,
            kind: 'category',
            prefix: '',
            to: 0,
        });
        expect(labelFilterCompletion('a::x and pri', 12)).toEqual({
            from: 9,
            kind: 'category',
            prefix: 'pri',
            to: 12,
        });
        expect(labelFilterCompletion('(pr', 3)).toMatchObject({
            kind: 'category',
            prefix: 'pr',
        });
    });

    it('offers the category’s values after ::, [ and ,', () => {
        expect(labelFilterCompletion('priority::hi', 12)).toEqual({
            category: 'priority',
            from: 10,
            kind: 'value',
            prefix: 'hi',
            to: 12,
        });
        expect(labelFilterCompletion('area::[api, w', 13)).toMatchObject({
            category: 'area',
            kind: 'value',
            prefix: 'w',
        });
        // The caret inside a name: what's before it is the prefix.
        expect(labelFilterCompletion('area::web', 7)).toEqual({
            category: 'area',
            from: 6,
            kind: 'value',
            prefix: 'w',
            to: 9,
        });
    });

    it('offers and / or after a term, nothing after !', () => {
        expect(labelFilterCompletion('a::x ', 5)).toMatchObject({
            kind: 'keyword',
        });
        expect(labelFilterCompletion('a::[x] o', 8)).toMatchObject({
            kind: 'keyword',
            prefix: 'o',
        });
        expect(labelFilterCompletion('a::!', 4)).toBeNull();
    });
});
