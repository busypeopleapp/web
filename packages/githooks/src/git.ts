import { execFileSync } from 'node:child_process';

/** Runs git and returns its stdout. Throws with git's stderr on failure. */
export function git(...args: string[]): string {
    return execFileSync('git', args, {
        encoding: 'utf-8',
        stdio: ['ignore', 'pipe', 'pipe'],
    });
}

/** Splits git output into its non-empty lines. */
export function lines(output: string): string[] {
    return output
        .split('\n')
        .map((line) => line.trim())
        .filter((line) => line !== '');
}

/** Git's hash of the empty tree, to diff against before the first commit. */
const EMPTY_TREE = '4b825dc642cb6eb9a060e54bf8d69288fbee4904';

/**
 * Paths in the index that differ from `base` (HEAD by default; all of them
 * on a first commit).
 */
export function stagedPaths(diffFilter?: string, base?: string): string[] {
    const args = ['diff', '--cached', '--name-only', '--no-renames'];
    if (diffFilter) {
        args.push(`--diff-filter=${diffFilter}`);
    }
    if (base) {
        args.push(base);
    }
    return lines(git(...args));
}

/** The parent of HEAD, or the empty tree when HEAD is the first commit. */
export function headParent(): string {
    try {
        return git('rev-parse', '--verify', '-q', 'HEAD^').trim();
    } catch {
        return EMPTY_TREE;
    }
}

/** Path of the marker prepare-commit-msg leaves when amending. */
export function amendMarkerPath(): string {
    return git('rev-parse', '--git-path', 'busypeople-amend').trim();
}
