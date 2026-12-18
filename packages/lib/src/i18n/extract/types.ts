/** A source location reference. */
export interface IReference {
    file: string; // relative path from project root
    line: number; // 1-based line number
}

/** Default domain for entries without an explicit domain. */
export const DEFAULT_DOMAIN = 'default';

/** A single extracted translatable entry. */
export interface IPotEntry {
    comment?: string;
    domain: string;
    flags?: string[];
    msgctxt?: string;
    msgid: string;
    msgidPlural?: string;
    references: IReference[];
}

/** Describes which positional arguments of a method carry which semantic role. */
export interface IMethodSignature {
    context?: number; // argument index for context
    domain?: number; // argument index for domain (0-based)
    msgid: number; // argument index for msgid
    msgidPlural?: number; // argument index for plural
}
