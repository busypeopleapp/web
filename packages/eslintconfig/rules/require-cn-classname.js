/** @type {import('eslint').Rule.RuleModule} */
export default {
    meta: {
        type: 'suggestion',
        docs: {
            description:
                'Require cn() for className props with multiple classes.',
        },
        fixable: 'code',
        messages: {
            requireCn:
                'className with multiple classes must use cn(). Use cn(…) from @busypeople/ui/lib/utils.',
        },
        schema: [],
    },
    create(context) {
        let cnImported = false;
        let lastImportNode = null;

        return {
            ImportDeclaration(node) {
                lastImportNode = node;
                for (const spec of node.specifiers) {
                    if (spec.type === 'ImportSpecifier' && spec.imported.name === 'cn') {
                        cnImported = true;
                    }
                }
            },
            JSXAttribute(node) {
                if (node.name.name !== 'className') return;
                if (!node.value) return;

                const value = node.value;
                let raw = null;

                // className="foo bar"
                if (value.type === 'Literal' && typeof value.value === 'string') {
                    raw = value.value;
                }

                // className={'foo bar'} or className={`foo bar`}
                if (value.type === 'JSXExpressionContainer') {
                    const expr = value.expression;

                    if (expr.type === 'Literal' && typeof expr.value === 'string') {
                        raw = expr.value;
                    }

                    if (
                        expr.type === 'TemplateLiteral' &&
                        expr.expressions.length === 0 &&
                        expr.quasis.length === 1
                    ) {
                        raw = expr.quasis[0].value.cooked;
                    }
                }

                if (raw === null) return;

                const classes = raw.trim().split(/\s+/).filter(Boolean);
                if (classes.length < 2) return;

                const sourceCode = context.sourceCode ?? context.getSourceCode();

                context.report({
                    node,
                    messageId: 'requireCn',
                    *fix(fixer) {
                        const args = classes
                            .map((cls) => {
                                if (cls.includes("'")) {
                                    return `"${cls}"`;
                                }
                                return `'${cls}'`;
                            })
                            .join(', ');

                        const replacement = `className={cn(${args})}`;

                        yield fixer.replaceText(node, replacement);

                        if (!cnImported) {
                            const importStatement = "import { cn } from '@busypeople/ui/lib/utils';\n";
                            if (lastImportNode) {
                                yield fixer.insertTextAfter(lastImportNode, '\n' + importStatement);
                            } else {
                                yield fixer.insertTextBeforeRange([0, 0], importStatement + '\n');
                            }
                            cnImported = true;
                        }
                    },
                });
            },
        };
    },
};
