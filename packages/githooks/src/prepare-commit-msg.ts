import { amendMarkerPath, git } from '@busypeople/githooks/git';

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
    if (isAmend(source, sha, head())) {
        writeFileSync(marker, '', 'utf-8');
    } else {
        rmSync(marker, { force: true });
    }
}

if (import.meta.main) {
    main();
}
