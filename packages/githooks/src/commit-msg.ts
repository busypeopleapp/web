import {
    amendMarkerPath,
    headParent,
    stagedPaths,
} from '@busypeople/githooks/git';
import type { Scope } from '@busypeople/githooks/scopes';
import { neededScopes, VALID_SCOPES } from '@busypeople/githooks/scopes';

import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

/** Conventional Commits types, as in \@commitlint/config-conventional. */
export const TYPES = [
    'build',
    'chore',
    'ci',
    'docs',
    'feat',
    'fix',
    'perf',
    'refactor',
    'revert',
    'style',
    'test',
] as const;

/** Longest header, as commitlint's `header-max-length` in config-conventional. */
export const MAX_HEADER_LENGTH = 100;

/** Scope that is never removed, even when no staged file needs it. */
export const KEPT_SCOPE = 'general';

/** A commit message the hook refuses. */
export class CommitMessageError extends Error {
    override name = 'CommitMessageError';
}

/** The parts of a Conventional Commits header. */
export interface IHeader {
    breaking: boolean;
    scopes: string[];
    subject: string;
    type: string;
}

/** What {@link run} did to a message. */
export interface IResult {
    added: Scope[];
    message: string;
    removed: string[];
    scopes: string[];
}

const HEADER_RE =
    /^(?<type>[a-z]+)(?:\((?<scopes>[^()]*)\))?(?<breaking>!)?: (?<subject>\S.*)$/;

// Messages git writes itself, left alone (commitlint ignores them too).
const IGNORED_RE = /^(Merge |Revert "|fixup! |squash! |amend! )/;

/** Parses a header, `type(scope1, scope2)!: subject`. */
export function parseHeader(header: string): IHeader {
    const match = HEADER_RE.exec(header);
    const type = match?.groups?.type ?? '';
    if (!match?.groups || !(TYPES as readonly string[]).includes(type)) {
        throw new CommitMessageError(
            `commit message does not follow Conventional Commits: ${JSON.stringify(header)}\n` +
                `    expected "type(scope1, scope2): subject", type one of [${TYPES.join(', ')}]`,
        );
    }
    const scopes: string[] = [];
    for (const raw of (match.groups.scopes ?? '').split(',')) {
        const scope = raw.trim();
        if (scope !== '' && !scopes.includes(scope)) {
            scopes.push(scope);
        }
    }
    return {
        breaking: match.groups.breaking === '!',
        scopes,
        subject: match.groups.subject,
        type,
    };
}

/** Builds a header back, without parentheses when there is no scope. */
export function formatHeader(header: IHeader): string {
    const scopes =
        header.scopes.length > 0 ? `(${header.scopes.join(', ')})` : '';
    return `${header.type}${scopes}${header.breaking ? '!' : ''}: ${header.subject}`;
}

/** Throws when a scope is not in {@link VALID_SCOPES}. */
export function validateScopes(scopes: string[]): void {
    const invalid = scopes.filter(
        (scope) => !(VALID_SCOPES as readonly string[]).includes(scope),
    );
    if (invalid.length > 0) {
        throw new CommitMessageError(
            `invalid scope: [${invalid.map((s) => JSON.stringify(s)).join(', ')}], ` +
                `must be one or more of [${VALID_SCOPES.join(', ')}]`,
        );
    }
}

/**
 * Validates a commit message and fixes its scopes for the staged paths:
 * adds the missing ones, removes the ones no path needs (except
 * {@link KEPT_SCOPE}) and sorts them. Only the header changes.
 */
export function run(message: string, staged: string[]): IResult {
    const lines = message.split('\n');
    // Git comments (`#`) may come first with some templates.
    const index = lines.findIndex(
        (line) => line.trim() !== '' && !line.startsWith('#'),
    );
    if (index === -1) {
        throw new CommitMessageError('empty commit message');
    }
    if (IGNORED_RE.test(lines[index])) {
        return { added: [], message, removed: [], scopes: [] };
    }

    const header = parseHeader(lines[index].trimEnd());
    validateScopes(header.scopes);

    const needed = neededScopes(staged);
    const added = [...needed.keys()].filter(
        (scope) => !header.scopes.includes(scope),
    );
    const removed = header.scopes.filter(
        (scope) => scope !== KEPT_SCOPE && !needed.has(scope as Scope),
    );
    const scopes = [
        ...header.scopes.filter((scope) => !removed.includes(scope)),
        ...added,
    ].sort();

    const fixed = formatHeader({ ...header, scopes });
    // commitlint checked the length before the scopes changed.
    if (fixed.length > MAX_HEADER_LENGTH) {
        throw new CommitMessageError(
            `header must not be longer than ${MAX_HEADER_LENGTH} characters once its scopes are fixed, ` +
                `it is ${fixed.length}: ${JSON.stringify(fixed)}\n    shorten the subject`,
        );
    }
    lines[index] = fixed;
    return { added, message: lines.join('\n'), removed, scopes };
}

function main(): void {
    const file = process.argv[2];
    if (!file) {
        process.stderr.write('usage: commit-msg <commit message file>\n');
        process.exit(1);
    }
    try {
        // When amending, the commit replaces HEAD: its files are those that
        // differ from HEAD's parent, not from HEAD.
        const marker = amendMarkerPath();
        const amending = existsSync(marker);
        rmSync(marker, { force: true });
        const message = readFileSync(file, 'utf-8');
        const result = run(
            message,
            amending ? stagedPaths(undefined, headParent()) : stagedPaths(),
        );
        if (result.message === message) {
            return;
        }
        writeFileSync(file, result.message, 'utf-8');
        if (result.added.length > 0) {
            process.stderr.write(
                `ℹ️  Auto-added scopes: ${result.added.join(', ')}\n`,
            );
        }
        if (result.removed.length > 0) {
            process.stderr.write(
                `ℹ️  Auto-removed scopes: ${result.removed.join(', ')}\n`,
            );
        }
        process.stderr.write(
            `ℹ️  Final scopes: ${result.scopes.join(', ') || '(none)'}\n`,
        );
    } catch (err) {
        process.stderr.write(
            `⚠️  ${err instanceof Error ? err.message : String(err)}\n`,
        );
        process.exit(1);
    }
}

if (import.meta.main) {
    main();
}
