// Root files only: each package has its own .lintstagedrc.json. A function,
// so lint-staged doesn't append the staged file names to the command.
export default {
    'pnpm-lock.yaml': () => 'pnpm license-check',
};
