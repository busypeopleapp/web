/** @type {import('eslint').Rule.RuleModule} */
export default {
    meta: {
        type: 'layout',
        docs: {
            description:
                'Enforce one class per string, alphabetical sorting, and a blank line before non-string arguments in cn() calls (4+ classes).',
        },
        fixable: 'code',
        messages: {
            sort: 'cn() calls with 4+ classes must use one class per string, sorted alphabetically, with a blank line before non-string arguments.',
        },
        schema: [],
    },
    create(context) {
        return {
            CallExpression(node) {
                if (
                    node.callee.type !== 'Identifier' ||
                    node.callee.name !== 'cn'
                ) {
                    return;
                }

                if (node.arguments.length === 0) return;

                const classes = [];
                const nonStringArgs = [];
                let hasMultiClass = false;

                for (const arg of node.arguments) {
                    if (
                        arg.type === 'Literal' &&
                        typeof arg.value === 'string'
                    ) {
                        const parts = arg.value
                            .trim()
                            .split(/\s+/)
                            .filter(Boolean);
                        if (parts.length === 0) continue;
                        if (parts.length > 1) hasMultiClass = true;
                        classes.push(...parts);
                    } else {
                        nonStringArgs.push(arg);
                    }
                }

                if (classes.length < 4) return;

                const sorted = [...classes].sort();
                const isSorted = classes.every((c, i) => c === sorted[i]);

                let stringsFirst = true;
                let seenNonString = false;
                for (const arg of node.arguments) {
                    if (
                        arg.type === 'Literal' &&
                        typeof arg.value === 'string'
                    ) {
                        if (seenNonString) {
                            stringsFirst = false;
                            break;
                        }
                    } else {
                        seenNonString = true;
                    }
                }

                // Check blank line between string group and non-string group
                let hasBlankLine = true;
                if (nonStringArgs.length > 0 && classes.length > 0) {
                    const lastStringArg = [...node.arguments]
                        .reverse()
                        .find(
                            (a) =>
                                a.type === 'Literal' &&
                                typeof a.value === 'string',
                        );
                    const firstNonStringArg = node.arguments.find(
                        (a) =>
                            !(
                                a.type === 'Literal' &&
                                typeof a.value === 'string'
                            ),
                    );
                    if (lastStringArg && firstNonStringArg) {
                        const gap =
                            firstNonStringArg.loc.start.line -
                            lastStringArg.loc.end.line;
                        if (gap < 2) hasBlankLine = false;
                    }
                }

                if (!hasMultiClass && isSorted && stringsFirst && hasBlankLine)
                    return;

                const sourceCode =
                    context.sourceCode ?? context.getSourceCode();

                context.report({
                    node,
                    messageId: 'sort',
                    fix(fixer) {
                        const lineText =
                            sourceCode.lines[node.loc.start.line - 1];
                        const lineIndent = lineText.match(/^\s*/)[0];
                        const argIndent = lineIndent + '    ';

                        const classLines = [];
                        for (const cls of sorted) {
                            if (cls.includes("'")) {
                                classLines.push(`${argIndent}"${cls}"`);
                            } else {
                                classLines.push(`${argIndent}'${cls}'`);
                            }
                        }

                        const nonStringLines = [];
                        for (const arg of nonStringArgs) {
                            nonStringLines.push(
                                `${argIndent}${sourceCode.getText(arg)}`,
                            );
                        }

                        const openParen = sourceCode.getTokenAfter(node.callee);
                        const closeParen = sourceCode.getLastToken(node);

                        const groups = [classLines.join(',\n')];
                        if (nonStringLines.length > 0) {
                            groups.push(nonStringLines.join(',\n'));
                        }
                        const replacement = `\n${groups.join(',\n\n')},\n${lineIndent}`;

                        return fixer.replaceTextRange(
                            [openParen.range[1], closeParen.range[0]],
                            replacement,
                        );
                    },
                });
            },
        };
    },
};
