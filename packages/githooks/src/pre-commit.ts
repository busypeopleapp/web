import { generatedPaths } from '@busypeople/githooks/generated';
import { git, stagedPaths } from '@busypeople/githooks/git';

/** Branch nobody commits on: every change goes through a merge request. */
export const PROTECTED_BRANCH = 'main';

/** Files only automated tools may change, with the reason. */
export const FORBIDDEN_FILES: Readonly<Record<string, string>> = {
    'CHANGELOG.md': 'the main pipeline regenerates it after each merge',
};

/** A check failed: the message explains why and how to fix it. */
export class CheckError extends Error {
    override name = 'CheckError';
}

/** Refuses commits on {@link PROTECTED_BRANCH}. */
export function checkBranch(branch: string): void {
    if (branch === PROTECTED_BRANCH) {
        throw new CheckError(
            `Committing on ${PROTECTED_BRANCH} is not allowed: every change goes through a merge request.\n` +
                'Move your work to a branch with: git switch -c <branch>',
        );
    }
}

/**
 * Refuses staged generated files. Only added, copied, modified or renamed
 * paths are passed in: removing a generated file from the index is allowed.
 */
export function checkGenerated(paths: string[]): void {
    const found = generatedPaths(paths);
    if (found.length > 0) {
        throw new CheckError(
            'Generated files must not be committed, `pnpm generate` rebuilds them:\n' +
                found.map((path) => `    ${path}\n`).join('') +
                'Unstage them with: git rm --cached <file>',
        );
    }
}

/** Refuses the files in {@link FORBIDDEN_FILES}. */
export function checkForbidden(paths: string[]): void {
    for (const path of paths) {
        const reason = FORBIDDEN_FILES[path];
        if (reason) {
            throw new CheckError(
                `You're trying to commit ${JSON.stringify(path)} which is forbidden because: ${reason}`,
            );
        }
    }
}

function currentBranch(): string {
    // Empty when HEAD is detached; works before the first commit too.
    try {
        return git('symbolic-ref', '--short', '-q', 'HEAD').trim();
    } catch {
        return '';
    }
}

function step(title: string, check: () => string): void {
    process.stdout.write(`\n>> ${title}\n`);
    try {
        process.stdout.write(`👍  ${check()}\n`);
    } catch (err) {
        process.stderr.write(
            `⚠️  ${err instanceof Error ? err.message : String(err)}\n`,
        );
        process.exit(1);
    }
}

function main(): void {
    step('Checking the branch', () => {
        const branch = currentBranch();
        checkBranch(branch);
        return `Committing on ${branch || 'a detached HEAD'}`;
    });
    step('Checking for generated files', () => {
        checkGenerated(stagedPaths('ACMR'));
        return 'No generated files committed';
    });
    step('Checking for forbidden files', () => {
        checkForbidden(stagedPaths());
        return 'All committed files allowed';
    });
}

if (import.meta.main) {
    main();
}
