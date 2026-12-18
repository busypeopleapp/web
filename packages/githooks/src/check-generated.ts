import { generatedPaths } from '@busypeople/githooks/generated';
import { git, lines } from '@busypeople/githooks/git';

/**
 * Fails when a generated file is tracked. The pre-commit hook refuses them
 * already; this catches commits made with --no-verify. Run by `pnpm lint`.
 */
function main(): void {
    process.stdout.write('>> Checking that no generated file is tracked\n');
    const found = generatedPaths(lines(git('ls-files', '--full-name', ':/')));
    if (found.length === 0) {
        return;
    }
    process.stderr.write(found.map((path) => `${path}\n`).join(''));
    process.stderr.write(
        '>> Generated files must not be committed, unstage them with: git rm --cached <file>\n',
    );
    process.exit(1);
}

main();
