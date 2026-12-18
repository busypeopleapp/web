import {
    type LabelNameProblem,
    labelNameProblem,
    sameLabelName,
} from '@busypeople/lib/labels/names';

/** Longest expression, in characters. */
const FILTER_MAX_LENGTH = 1000;
/** Most terms in an expression (each listed value counts). */
const FILTER_MAX_TERMS = 50;
/** Deepest nesting of parentheses. */
const FILTER_MAX_DEPTH = 10;
/** Most values in a list. */
const FILTER_MAX_LIST = 50;

/**
 * What a term asks of a category: a value (`is`), one of some (`any`,
 * `[…]`), set but none of some (`none`, `![…]`), any value (`set`, `*`),
 * no value (`unset`, `!*`).
 */
export type LabelFilterOp = 'any' | 'is' | 'none' | 'set' | 'unset';

/** One term: a category, what's asked of it, and its values. */
export interface ILabelTerm {
    category: string;
    kind: 'term';
    op: LabelFilterOp;
    /** One for `is`, one or more for `any` and `none`, none otherwise. */
    values: string[];
}

/** A parsed expression. */
export type LabelFilter =
    | ILabelTerm
    | { item: LabelFilter; kind: 'not' }
    | { items: LabelFilter[]; kind: 'and' | 'or' };

/**
 * Why an expression is refused: the server's reasons (unexpected end,
 * unexpected text, invalid name, invalid list, too long, too complex,
 * nested too deep).
 */
export type LabelFilterErrorCode =
    /** It ends where more was expected. */
    | 'end'
    /** An empty list, or one of more than 50 values. */
    | 'list'
    /** An invalid category or value name (see `problem`). */
    | 'name'
    /** More than 50 terms (each listed value counts). */
    | 'too-complex'
    /** Nested more than 10 levels deep. */
    | 'too-deep'
    /** Over 1000 characters. */
    | 'too-long'
    /** Something where it doesn't belong, or a character with no place. */
    | 'unexpected';

/** An expression that can't be read: what, and where. */
export class LabelFilterError extends Error {
    constructor(
        readonly code: LabelFilterErrorCode,
        /** Where it starts, in the NFC text (UTF-16 offsets). */
        readonly start: number,
        /** Where it ends (after it), the same way. */
        readonly end: number,
        /** For `name`: what's wrong with it. */
        readonly problem?: LabelNameProblem,
    ) {
        super(`label filter: ${code} at ${start}`);
        this.name = 'LabelFilterError';
    }
}

type TokenType =
    '!' | '(' | ')' | '*' | ',' | '::' | '[' | ']' | 'bad' | 'name' | 'space';

interface IToken {
    end: number;
    start: number;
    text: string;
    type: TokenType;
}

const NAME_CHAR = /[\p{L}\p{M}\p{N}_.-]/u;
const SYMBOLS = new Set(['!', '(', ')', '*', ',', '[', ']']);
const KEYWORDS = new Set(['and', 'not', 'or']);

/** The tokens of an expression, spaces and unknown characters included. */
function lex(text: string): IToken[] {
    const tokens: IToken[] = [];
    let i = 0;
    while (i < text.length) {
        const start = i;
        // By code point: a letter may take two UTF-16 units.
        const c = String.fromCodePoint(text.codePointAt(i)!);
        let type: TokenType;
        if (/\s/u.test(c)) {
            while (i < text.length && /\s/u.test(text[i]!)) i += 1;
            type = 'space';
        } else if (text.startsWith('::', i)) {
            i += 2;
            type = '::';
        } else if (SYMBOLS.has(c)) {
            i += 1;
            type = c as TokenType;
        } else if (NAME_CHAR.test(c)) {
            while (i < text.length) {
                const cp = String.fromCodePoint(text.codePointAt(i)!);
                if (!NAME_CHAR.test(cp)) break;
                i += cp.length;
            }
            type = 'name';
        } else {
            i += c.length;
            type = 'bad';
        }
        tokens.push({ end: i, start, text: text.slice(start, i), type });
    }
    return tokens;
}

/** Where a UTF-16 index falls in code points (the server's offsets). */
export function codePointOffset(text: string, index: number): number {
    return [...text.slice(0, index)].length;
}

/** The UTF-16 index of a code point offset (the server's, to highlight). */
export function stringIndex(text: string, codePoints: number): number {
    let index = 0;
    let count = 0;
    for (const char of text) {
        if (count >= codePoints) break;
        index += char.length;
        count += 1;
    }
    return index;
}

/** A name token used as `and`, `or` or `not` (not followed by `::`). */
function keyword(tokens: IToken[], i: number): null | string {
    const token = tokens[i];
    if (token?.type !== 'name') return null;
    const word = token.text.toLowerCase();
    if (!KEYWORDS.has(word)) return null;
    return tokens[i + 1]?.type === '::' ? null : word;
}

/**
 * Reads an expression of the label filter language:
 * `category::value`, `category::*` (set), `category::!*` (not set),
 * `category::[v1, v2]` (one of), `category::![v1, v2]` (set, none of),
 * combined with `not`, `and` and `or` (tightest first) and parentheses.
 * Blank: null (no filter). Read once NFC-normalized, as the server does:
 * error offsets are in that text. Throws a `LabelFilterError` when it
 * can't.
 */
export function parseLabelFilter(input: string): LabelFilter | null {
    // As the server reads it: NFC, its length in code points.
    const text = input.normalize('NFC');
    if ([...text].length > FILTER_MAX_LENGTH) {
        throw new LabelFilterError(
            'too-long',
            stringIndex(text, FILTER_MAX_LENGTH),
            text.length,
        );
    }
    const tokens = lex(text).filter((t) => t.type !== 'space');
    const bad = tokens.find((t) => t.type === 'bad');
    if (bad) throw new LabelFilterError('unexpected', bad.start, bad.end);
    if (tokens.length === 0) return null;

    let at = 0;
    let terms = 0;
    const end = () => new LabelFilterError('end', text.length, text.length);
    const unexpected = (token: IToken) =>
        new LabelFilterError('unexpected', token.start, token.end);
    const next = (): IToken => {
        const token = tokens[at];
        if (!token) throw end();
        at += 1;
        return token;
    };
    const expect = (type: TokenType): IToken => {
        const token = next();
        if (token.type !== type) throw unexpected(token);
        return token;
    };
    const count = (token: IToken, n = 1) => {
        terms += n;
        if (terms > FILTER_MAX_TERMS) {
            throw new LabelFilterError('too-complex', token.start, token.end);
        }
    };
    const name = (): string => {
        const token = expect('name');
        const problem = labelNameProblem(token.text);
        if (problem) {
            throw new LabelFilterError('name', token.start, token.end, problem);
        }
        return token.text;
    };
    const list = (open: IToken): string[] => {
        const values: string[] = [];
        if (tokens[at]?.type === ']') {
            throw new LabelFilterError('list', open.start, tokens[at]!.end);
        }
        for (;;) {
            const token = tokens[at];
            values.push(name());
            if (values.length > FILTER_MAX_LIST) {
                throw new LabelFilterError('list', token!.start, token!.end);
            }
            count(token!);
            const sep = next();
            if (sep.type === ']') return values;
            if (sep.type !== ',') throw unexpected(sep);
        }
    };
    const term = (): ILabelTerm => {
        const first = tokens[at];
        if (!first) throw end();
        if (first.type !== 'name') throw unexpected(first);
        const category = name();
        expect('::');
        const token = next();
        switch (token.type) {
            case '*':
                count(token);
                return { category, kind: 'term', op: 'set', values: [] };
            case '!': {
                const after = next();
                if (after.type === '*') {
                    count(token);
                    return { category, kind: 'term', op: 'unset', values: [] };
                }
                if (after.type === '[') {
                    return {
                        category,
                        kind: 'term',
                        op: 'none',
                        values: list(after),
                    };
                }
                throw unexpected(after);
            }
            case '[':
                return {
                    category,
                    kind: 'term',
                    op: 'any',
                    values: list(token),
                };
            case 'name':
                at -= 1;
                count(token);
                return { category, kind: 'term', op: 'is', values: [name()] };
            default:
                throw unexpected(token);
        }
    };
    const atom = (depth: number): LabelFilter => {
        const token = tokens[at];
        if (token?.type === '(') {
            if (depth >= FILTER_MAX_DEPTH) {
                throw new LabelFilterError('too-deep', token.start, token.end);
            }
            at += 1;
            const inner = or(depth + 1);
            expect(')');
            return inner;
        }
        return term();
    };
    const not = (depth: number): LabelFilter => {
        if (keyword(tokens, at) === 'not') {
            at += 1;
            return { item: not(depth), kind: 'not' };
        }
        return atom(depth);
    };
    const and = (depth: number): LabelFilter => {
        const items = [not(depth)];
        while (keyword(tokens, at) === 'and') {
            at += 1;
            items.push(not(depth));
        }
        return items.length === 1 ? items[0]! : { items, kind: 'and' };
    };
    const or = (depth: number): LabelFilter => {
        const items = [and(depth)];
        while (keyword(tokens, at) === 'or') {
            at += 1;
            items.push(and(depth));
        }
        return items.length === 1 ? items[0]! : { items, kind: 'or' };
    };

    const filter = or(0);
    if (at < tokens.length) throw unexpected(tokens[at]!);
    return filter;
}

/** A term written back. */
function printTerm({ category, op, values }: ILabelTerm): string {
    switch (op) {
        case 'any':
            return `${category}::[${values.join(', ')}]`;
        case 'is':
            return `${category}::${values[0] ?? ''}`;
        case 'none':
            return `${category}::![${values.join(', ')}]`;
        case 'set':
            return `${category}::*`;
        case 'unset':
            return `${category}::!*`;
    }
}

/**
 * An expression written back, with only the parentheses it needs: it
 * reads back the same.
 */
export function printLabelFilter(filter: LabelFilter | null): string {
    if (!filter) return '';
    const wrap = (inner: LabelFilter, around: 'and' | 'not' | 'or') => {
        const text = printLabelFilter(inner);
        const needs =
            (around === 'and' && inner.kind === 'or') ||
            (around === 'not' && (inner.kind === 'or' || inner.kind === 'and'));
        return needs ? `(${text})` : text;
    };
    switch (filter.kind) {
        case 'term':
            return printTerm(filter);
        case 'not':
            return `not ${wrap(filter.item, 'not')}`;
        case 'and':
            return filter.items.map((i) => wrap(i, 'and')).join(' and ');
        case 'or':
            return filter.items.map((i) => wrap(i, 'or')).join(' or ');
    }
}

/**
 * The builder's chips of an expression, when it's a plain AND of terms
 * (or one term, or nothing); null otherwise: it can only be edited as
 * text.
 */
export function labelFilterChips(
    filter: LabelFilter | null,
): ILabelTerm[] | null {
    if (!filter) return [];
    if (filter.kind === 'term') return [filter];
    if (filter.kind === 'and' && filter.items.every((i) => i.kind === 'term')) {
        return filter.items as ILabelTerm[];
    }
    return null;
}

/**
 * The builder's chips of an expression's text, or null when chips can't
 * say it or it can't be read.
 */
export function labelFilterChipsOf(text: string): ILabelTerm[] | null {
    try {
        return labelFilterChips(parseLabelFilter(text));
    } catch {
        return null;
    }
}

/** A chip with what its operator needs: a value, or one at least. */
function complete(chip: ILabelTerm): boolean {
    if (chip.op === 'is') return chip.values.length === 1;
    if (chip.op === 'any' || chip.op === 'none') return chip.values.length > 0;
    return true;
}

/** The builder's chips as an expression (an AND); incomplete ones left out. */
export function chipsLabelFilter(chips: ILabelTerm[]): LabelFilter | null {
    const done = chips.filter(complete);
    if (done.length === 0) return null;
    return done.length === 1 ? done[0]! : { items: done, kind: 'and' };
}

/** An item's label by names: its category's and its value's. */
export interface ILabelNamed {
    category: { name: string };
    value: { name: string };
}

/**
 * Whether an item's labels match a filter, as the server reads it (to
 * filter what's already loaded): `is` and `any` need one of the values,
 * `set` any value, `unset` none, `none` the category set with none of the
 * values. Names match ignoring case. No filter matches everything.
 */
export function matchLabelFilter(
    filter: LabelFilter | null,
    labels: readonly ILabelNamed[],
): boolean {
    if (!filter) return true;
    switch (filter.kind) {
        case 'and':
            return filter.items.every((i) => matchLabelFilter(i, labels));
        case 'or':
            return filter.items.some((i) => matchLabelFilter(i, labels));
        case 'not':
            return !matchLabelFilter(filter.item, labels);
        case 'term': {
            const values = labels
                .filter((l) => sameLabelName(l.category.name, filter.category))
                .map((l) => l.value.name);
            const listed = (v: string) =>
                filter.values.some((w) => sameLabelName(v, w));
            switch (filter.op) {
                case 'any':
                case 'is':
                    return values.some(listed);
                case 'none':
                    return values.length > 0 && !values.some(listed);
                case 'set':
                    return values.length > 0;
                case 'unset':
                    return values.length === 0;
            }
        }
    }
}

/**
 * A label clicked (a chip in a list): the filter narrowed to it. Added as
 * a chip when chips can say the filter (unless already there), else
 * `(filter) and category::value`.
 */
export function addLabelFilterTerm(
    expression: string,
    category: string,
    value: string,
): string {
    const term: ILabelTerm = {
        category,
        kind: 'term',
        op: 'is',
        values: [value],
    };
    const chips = labelFilterChipsOf(expression);
    if (chips) {
        const there = chips.some(
            (c) =>
                sameLabelName(c.category, category) &&
                (c.op === 'is' || c.op === 'any') &&
                c.values.length === 1 &&
                sameLabelName(c.values[0]!, value),
        );
        return printLabelFilter(
            chipsLabelFilter(there ? chips : [...chips, term]),
        );
    }
    return `(${expression.trim()}) and ${printLabelFilter(term)}`;
}

/**
 * Facets: a value clicked, added to (or taken from) its category's "is any
 * of" chip, made when there's none, dropped once empty.
 */
export function toggleFacetValue(
    chips: ILabelTerm[],
    category: string,
    value: string,
): ILabelTerm[] {
    const index = chips.findIndex(
        (c) =>
            sameLabelName(c.category, category) &&
            (c.op === 'any' || c.op === 'is'),
    );
    if (index < 0) {
        return [
            ...chips,
            { category, kind: 'term', op: 'any', values: [value] },
        ];
    }
    const chip = chips[index]!;
    const has = chip.values.some((v) => sameLabelName(v, value));
    const values = has
        ? chip.values.filter((v) => !sameLabelName(v, value))
        : [...chip.values, value];
    if (values.length === 0) return chips.filter((_, i) => i !== index);
    return chips.map((c, i) => (i === index ? { ...c, op: 'any', values } : c));
}

/** Facets: "Not set" clicked, its chip added or dropped. */
export function toggleFacetUnset(
    chips: ILabelTerm[],
    category: string,
): ILabelTerm[] {
    const has = chips.some(
        (c) => sameLabelName(c.category, category) && c.op === 'unset',
    );
    return has
        ? chips.filter(
              (c) => !(sameLabelName(c.category, category) && c.op === 'unset'),
          )
        : [...chips, { category, kind: 'term', op: 'unset', values: [] }];
}

/** A piece of an expression as it's highlighted. */
export interface ILabelFilterToken {
    end: number;
    kind:
        | 'category'
        | 'error'
        | 'keyword'
        | 'name'
        | 'operator'
        | 'paren'
        | 'space'
        | 'value';
    start: number;
    text: string;
}

/**
 * An expression cut for highlighting, whatever it holds (being typed):
 * categories, values, keywords, operators, and characters that have no
 * place in it. A name that's neither a category nor a value yet (being
 * typed) is `name`.
 */
export function labelFilterTokens(text: string): ILabelFilterToken[] {
    const tokens = lex(text);
    const solid = tokens.filter((t) => t.type !== 'space');
    let inList = false;
    let previous: IToken | undefined;
    const result: ILabelFilterToken[] = [];
    let s = 0;
    for (const token of tokens) {
        let kind: ILabelFilterToken['kind'];
        if (token.type === 'space') {
            kind = 'space';
        } else {
            const nextSolid = solid[s + 1];
            if (token.type === 'name') {
                if (nextSolid?.type === '::') kind = 'category';
                else if (inList || previous?.type === '::') kind = 'value';
                else if (KEYWORDS.has(token.text.toLowerCase())) {
                    kind = 'keyword';
                } else kind = 'name';
            } else if (token.type === 'bad') {
                kind = 'error';
            } else if (token.type === '(' || token.type === ')') {
                kind = 'paren';
            } else {
                kind = 'operator';
            }
            if (token.type === '[') inList = true;
            if (token.type === ']') inList = false;
            previous = token;
            s += 1;
        }
        result.push({
            end: token.end,
            kind,
            start: token.start,
            text: token.text,
        });
    }
    return result;
}

/** What to offer at the caret, and the text it replaces. */
export type LabelFilterCompletion =
    | { from: number; kind: 'category'; prefix: string; to: number }
    | { from: number; kind: 'keyword'; prefix: string; to: number }
    | {
          category: string;
          from: number;
          kind: 'value';
          prefix: string;
          to: number;
      };

/**
 * What can be typed at the caret: a category (at the start, after `(` or
 * a keyword), a value of the category before `::` (after it, `[` or `,`),
 * or `and` / `or` (after a term). The name being typed is the prefix, and
 * what's replaced runs to its end. Null where nothing is offered (after
 * `!`…).
 */
export function labelFilterCompletion(
    text: string,
    caret: number,
): LabelFilterCompletion | null {
    const tokens = lex(text);
    const current = tokens.find(
        (t) => t.type === 'name' && t.start < caret && caret <= t.end,
    );
    const from = current ? current.start : caret;
    const to = current ? current.end : caret;
    const prefix = current ? text.slice(current.start, caret) : '';
    const before = tokens.filter((t) => t.end <= from && t.type !== 'space');
    const previous = before.at(-1);

    // The category of the term whose value is typed: the name before
    // the `::` that opens it.
    const categoryOf = (index: number): null | string => {
        for (let i = index; i >= 1; i -= 1) {
            if (before[i]!.type === '::') {
                const named = before[i - 1];
                return named?.type === 'name' ? named.text : null;
            }
            if (before[i]!.type === ']' || before[i]!.type === '(') return null;
        }
        return null;
    };

    if (!previous || previous.type === '(') {
        return { from, kind: 'category', prefix, to };
    }
    const last = before.length - 1;
    if (
        previous.type === '::' ||
        previous.type === '[' ||
        previous.type === ','
    ) {
        const category = categoryOf(last);
        return category === null
            ? null
            : { category, from, kind: 'value', prefix, to };
    }
    if (previous.type === 'name') {
        const word = previous.text.toLowerCase();
        // A keyword (not a category: it's followed by what's typed).
        if (KEYWORDS.has(word) && before[last - 1]?.type !== '::') {
            const inList = before.some((t, i) => {
                if (t.type !== '[') return false;
                return !before.slice(i).some((u) => u.type === ']');
            });
            if (!inList) return { from, kind: 'category', prefix, to };
        }
        return { from, kind: 'keyword', prefix, to };
    }
    if (
        previous.type === ']' ||
        previous.type === '*' ||
        previous.type === ')'
    ) {
        return { from, kind: 'keyword', prefix, to };
    }
    return null;
}
