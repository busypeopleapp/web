import { amendMarkerPath, git } from '@busypeople/githooks/git';

import { execFileSync } from 'node:child_process';
import { rmSync, writeFileSync } from 'node:fs';

/**
 * Whether git is preparing an amend: it passes the source `commit` and the
 * commit whose message is reused, which is HEAD for `--amend`.
 */
export function isAmend(
    source: string | undefined,
    sha: string | undefined,
    head: string,
): boolean {
    return source === 'commit' && sha !== undefined && sha === head;
}

/** A git command line, as `ps` shows it: git, its options, then `commit`. */
const GIT_COMMIT_RE = /(?:^|[\s/])git\s+(?:-\S+(?:\s+\S+)?\s+)*?commit(?:\s|$)/;

/**
 * Whether a command line, as `ps` shows it, is a `git commit --amend`.
 * Null when it isn't a `git commit` at all.
 */
export function amendInCommand(command: string): boolean | null {
    if (!GIT_COMMIT_RE.test(command)) return null;
    return command.split(/\s+/).includes('--amend');
}

/**
 * Whether the `git commit` running this hook is an amend, from its command
 * line: with `--amend -m` (or `-F`), git passes the source `message` and no
 * commit, as for any commit with a message. Looks up the parent processes
 * (the husky scripts come in between) until the first `git commit`. False
 * where `ps` isn't there (Windows without a POSIX shell).
 */
function amendingCommand(): boolean {
    let pid = process.ppid;
    for (let depth = 0; depth < 8 && pid > 1; depth++) {
        let line: string;
        try {
            line = execFileSync('ps', ['-o', 'ppid=,args=', '-p', `${pid}`], {
                encoding: 'utf-8',
                stdio: ['ignore', 'pipe', 'ignore'],
            }).trim();
        } catch {
            return false;
        }
        const match = /^(\d+)\s+(.*)$/s.exec(line);
        if (!match) return false;
        const amend = amendInCommand(match[2]);
        if (amend !== null) return amend;
        pid = Number(match[1]);
    }
    return false;
}

function head(): string {
    try {
        return git('rev-parse', '--verify', '-q', 'HEAD').trim();
    } catch {
        return '';
    }
}

/**
 * Leaves a marker for the commit-msg hook, which git doesn't tell whether
 * the commit is an amend. Always rewritten, so it never goes stale.
 */
function main(): void {
    const [, source, sha] = process.argv.slice(2);
    const marker = amendMarkerPath();
    if (isAmend(source, sha, head()) || amendingCommand()) {
        writeFileSync(marker, '', 'utf-8');
    } else {
        rmSync(marker, { force: true });
    }
}

if (import.meta.main) {
    main();
}
