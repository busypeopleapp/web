import {
    FUNCTION_TABLE,
    METHOD_TABLE,
} from '@busypeople/lib/i18n/extract/method-table';
import { DEFAULT_DOMAIN } from '@busypeople/lib/i18n/extract/types';
import type {
    IMethodSignature,
    IPotEntry,
} from '@busypeople/lib/i18n/extract/types';

import { readFileSync } from 'node:fs';
import { relative } from 'node:path';
import ts from 'typescript';

/** Extracted gettext annotations from leading comments. */
interface IGettextAnnotations {
    comment?: string;
    flags?: string[];
}

/**
 * Extracts gettext annotations from the trivia (whitespace + comments)
 * preceding a node.
 *
 * - `// @gettext: <text>` — translator comment (`#.` in PO)
 * - `// @gettext-flags: <flags>` — flags (`#,` in PO), comma-separated
 *
 * Multiple `@gettext:` lines are joined with a space.
 * Multiple `@gettext-flags:` lines have their flags merged.
 *
 * Uses raw trivia scanning instead of `ts.getLeadingCommentRanges`
 * because TS does not attach leading comments to nodes inside certain
 * expression positions (e.g. ternary branches).
 */
function extractGettextAnnotations(
    node: ts.Node,
    sourceFile: ts.SourceFile,
): IGettextAnnotations {
    const fullText = sourceFile.getFullText();
    const trivia = fullText.slice(
        node.getFullStart(),
        node.getStart(sourceFile),
    );

    const comments: string[] = [];
    const flags: string[] = [];

    for (const line of trivia.split('\n')) {
        const commentMatch = line.match(/\/\/\s*@gettext:\s*(.+)/);
        if (commentMatch) {
            comments.push(commentMatch[1].trim());
        }

        const flagsMatch = line.match(/\/\/\s*@gettext-flags:\s*(.+)/);
        if (flagsMatch) {
            for (const flag of flagsMatch[1].split(',')) {
                const trimmed = flag.trim();
                if (trimmed) flags.push(trimmed);
            }
        }
    }

    const result: IGettextAnnotations = {};
    if (comments.length > 0) result.comment = comments.join(' ');
    if (flags.length > 0) result.flags = flags;
    return result;
}

/**
 * Extracts a static string value from a TS AST node.
 * Returns undefined if the node is not a string literal or
 * a template literal without substitutions.
 */
function extractStaticString(node: ts.Node): string | undefined {
    if (ts.isStringLiteral(node)) {
        return node.text;
    }
    if (ts.isNoSubstitutionTemplateLiteral(node)) {
        return node.text;
    }
    return undefined;
}

/**
 * Checks whether a source file imports the Gettext class.
 * Matches imports from any module path containing "gettext" (case-insensitive),
 * e.g. `@busypeople/lib/i18n/gettext`, `../gettext`, `./gettext`.
 */
function importsGettext(sourceFile: ts.SourceFile): boolean {
    for (const statement of sourceFile.statements) {
        if (!ts.isImportDeclaration(statement)) continue;

        const specifier = statement.moduleSpecifier;
        if (!ts.isStringLiteral(specifier)) continue;

        if (!/gettext/i.test(specifier.text)) continue;

        // `import Gettext from '...'` (default import)
        const importClause = statement.importClause;
        if (!importClause) continue;

        if (importClause.name?.text === 'Gettext') return true;

        // `import { Gettext } from '...'` or `import { default as Gettext } from '...'`
        const bindings = importClause.namedBindings;
        if (bindings && ts.isNamedImports(bindings)) {
            for (const el of bindings.elements) {
                if (el.name.text === 'Gettext') return true;
            }
        }
    }
    return false;
}

/**
 * Checks whether a source file imports the i18n hook (useI18N).
 * Matches imports from module paths containing "i18n" with a "use" identifier,
 * e.g. `@busypeople/ui/hooks/i18n/use`, `@/hooks/i18n/use`.
 */
function importsI18N(sourceFile: ts.SourceFile): boolean {
    for (const statement of sourceFile.statements) {
        if (!ts.isImportDeclaration(statement)) continue;

        const specifier = statement.moduleSpecifier;
        if (!ts.isStringLiteral(specifier)) continue;

        if (!/i18n/i.test(specifier.text)) continue;

        const importClause = statement.importClause;
        if (!importClause) continue;

        // `import useI18N from '...'`
        if (importClause.name && /^use/i.test(importClause.name.text))
            return true;

        // `import { useI18N } from '...'`
        const bindings = importClause.namedBindings;
        if (bindings && ts.isNamedImports(bindings)) {
            for (const el of bindings.elements) {
                if (/^use/i.test(el.name.text)) return true;
            }
        }
    }
    return false;
}

/**
 * Extracts all translatable entries from a single TypeScript source string.
 * Only extracts from files that import the Gettext class.
 *
 * @param filePath   - File path (used for reference comments and to determine ScriptKind).
 * @param sourceText - The source code to parse.
 */
export function extractFromSource(
    filePath: string,
    sourceText: string,
): IPotEntry[] {
    const scriptKind = filePath.endsWith('.tsx')
        ? ts.ScriptKind.TSX
        : ts.ScriptKind.TS;

    const sourceFile = ts.createSourceFile(
        filePath,
        sourceText,
        ts.ScriptTarget.Latest,
        true,
        scriptKind,
    );

    const hasGettext = importsGettext(sourceFile);
    const hasI18N = importsI18N(sourceFile);

    if (!hasGettext && !hasI18N) {
        return [];
    }

    const entries: IPotEntry[] = [];

    function tryExtract(
        node: ts.CallExpression,
        signature: IMethodSignature,
    ): void {
        const msgid = extractStaticString(node.arguments[signature.msgid]);
        if (msgid === undefined) {
            return;
        }

        const annotations = extractGettextAnnotations(node, sourceFile);

        const entry: IPotEntry = {
            domain: DEFAULT_DOMAIN,
            msgid,
            references: [
                {
                    file: filePath,
                    line:
                        sourceFile.getLineAndCharacterOfPosition(
                            node.getStart(sourceFile),
                        ).line + 1,
                },
            ],
        };

        if (annotations.comment) {
            entry.comment = annotations.comment;
        }
        if (annotations.flags) {
            entry.flags = annotations.flags;
        }

        if (signature.msgidPlural !== undefined) {
            entry.msgidPlural = extractStaticString(
                node.arguments[signature.msgidPlural],
            );
        }

        if (signature.context !== undefined) {
            entry.msgctxt = extractStaticString(
                node.arguments[signature.context],
            );
        }

        if (signature.domain !== undefined) {
            const domain = extractStaticString(
                node.arguments[signature.domain],
            );
            if (domain !== undefined) {
                entry.domain = domain;
            }
        }

        entries.push(entry);
    }

    function visit(node: ts.Node): void {
        if (ts.isCallExpression(node)) {
            // Property access: gettext._("hello")
            if (hasGettext && ts.isPropertyAccessExpression(node.expression)) {
                const methodName = node.expression.name.text;
                const signature = METHOD_TABLE.get(methodName);
                if (signature) {
                    tryExtract(node, signature);
                }
            }

            // Direct call: __("hello"), dgettext("domain", "hello")
            if (hasI18N && ts.isIdentifier(node.expression)) {
                const funcName = node.expression.text;
                const signature = FUNCTION_TABLE.get(funcName);
                if (signature) {
                    tryExtract(node, signature);
                }
            }
        }

        ts.forEachChild(node, visit);
    }

    visit(sourceFile);
    return entries;
}

/**
 * Deduplication key for a pot entry.
 */
function entryKey(e: IPotEntry): string {
    return [e.domain, e.msgctxt ?? '', e.msgid, e.msgidPlural ?? ''].join(
        '\x00',
    );
}

/**
 * Extracts translatable entries from multiple files, deduplicates,
 * and returns them sorted by first reference.
 *
 * @param filePaths - Absolute paths to the source files.
 * @param rootDir   - Root directory for computing relative reference paths.
 */
export function extractFromFiles(
    filePaths: string[],
    rootDir: string,
): IPotEntry[] {
    const merged = new Map<string, IPotEntry>();

    for (const filePath of filePaths) {
        const sourceText = readFileSync(filePath, 'utf-8');
        const relativePath = relative(rootDir, filePath);
        const entries = extractFromSource(relativePath, sourceText);

        for (const entry of entries) {
            const key = entryKey(entry);
            const existing = merged.get(key);
            if (existing) {
                existing.references.push(...entry.references);
                if (!existing.comment && entry.comment) {
                    existing.comment = entry.comment;
                }
                if (!existing.flags && entry.flags) {
                    existing.flags = entry.flags;
                }
            } else {
                merged.set(key, entry);
            }
        }
    }

    return [...merged.values()].sort((a, b) => {
        const refA = a.references[0];
        const refB = b.references[0];
        return refA.file.localeCompare(refB.file) || refA.line - refB.line;
    });
}
