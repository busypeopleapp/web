import type { IMethodSignature } from '@busypeople/lib/i18n/extract/types';

/**
 * Maps Gettext method names to the positional indices of their
 * string-bearing arguments.
 *
 * Index positions refer to the arguments array (0-based).
 * Arguments not listed (n, ...vars) are runtime values and ignored.
 */
export const METHOD_TABLE: ReadonlyMap<string, IMethodSignature> = new Map([
    ['_', { msgid: 0 }],
    ['Get', { msgid: 0 }],
    ['GetC', { context: 0, msgid: 1 }],
    ['GetN', { msgid: 0, msgidPlural: 1 }],
    ['GetCN', { context: 0, msgid: 1, msgidPlural: 2 }],
    ['GetD', { domain: 0, msgid: 1 }],
    ['GetDC', { context: 1, domain: 0, msgid: 2 }],
    ['GetDN', { domain: 0, msgid: 1, msgidPlural: 2 }],
    ['GetDCN', { context: 1, domain: 0, msgid: 2, msgidPlural: 3 }],
]);

/**
 * Maps i18n context function names (from useI18N hook) to argument signatures.
 * These are called as direct identifiers, e.g. `__("hello")`.
 */
export const FUNCTION_TABLE: ReadonlyMap<string, IMethodSignature> = new Map([
    ['__', { msgid: 0 }],
    ['__d', { domain: 0, msgid: 1 }],
    ['__dn', { domain: 0, msgid: 1, msgidPlural: 2 }],
    ['__dnp', { context: 1, domain: 0, msgid: 2, msgidPlural: 3 }],
    ['__dp', { context: 1, domain: 0, msgid: 2 }],
    ['__n', { msgid: 0, msgidPlural: 1 }],
    ['__np', { context: 0, msgid: 1, msgidPlural: 2 }],
    ['__p', { context: 0, msgid: 1 }],
    ['dgettext', { domain: 0, msgid: 1 }],
    ['dngettext', { domain: 0, msgid: 1, msgidPlural: 2 }],
    ['dnpgettext', { context: 1, domain: 0, msgid: 2, msgidPlural: 3 }],
    ['dpgettext', { context: 1, domain: 0, msgid: 2 }],
    ['gettext', { msgid: 0 }],
    ['ngettext', { msgid: 0, msgidPlural: 1 }],
    ['npgettext', { context: 0, msgid: 1, msgidPlural: 2 }],
    ['pgettext', { context: 0, msgid: 1 }],
]);
