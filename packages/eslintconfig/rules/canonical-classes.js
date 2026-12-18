import path from 'node:path';
import {
    MessageChannel,
    receiveMessageOnPort,
    Worker,
} from 'node:worker_threads';

/** Waiting longer for the design system than this: the rule gives up. */
const TIMEOUT_MS = 60_000;

let worker = null;
/** Said once: why the rule can't check anything. */
let failure = null;

/**
 * Asks the worker, synchronously (ESLint rules are), the canonical forms of
 * classes in the project's Tailwind design system.
 */
function suggestions(stylesheet, candidates) {
    if (failure) return {};
    if (!worker) {
        worker = new Worker(
            new URL('./canonical-classes.worker.js', import.meta.url),
        );
        // ESLint exits without waiting for it.
        worker.unref();
    }
    const shared = new Int32Array(new SharedArrayBuffer(4));
    const { port1, port2 } = new MessageChannel();
    worker.postMessage({ candidates, port: port2, shared, stylesheet }, [
        port2,
    ]);
    const waited = Atomics.wait(shared, 0, 0, TIMEOUT_MS);
    const reply = receiveMessageOnPort(port1)?.message;
    port1.close();
    if (waited === 'timed-out' || !reply) {
        failure = 'the Tailwind design system took too long to load';
    } else if (reply.error) {
        failure = reply.error;
    }
    if (failure) {
        console.warn(`@busypeople/canonical-classes: ${failure}`);
        return {};
    }
    return reply.suggestions;
}

/** The callees whose string arguments are classes. */
const CALLEES = new Set(['cn', 'cva']);

/** @type {import('eslint').Rule.RuleModule} */
export default {
    meta: {
        type: 'suggestion',
        docs: {
            description:
                'Write Tailwind classes in their canonical form (as the editor suggests), in cn() and cva() calls.',
        },
        fixable: 'code',
        messages: {
            canonical: 'The class `{{from}}` can be written as `{{to}}`.',
        },
        schema: [
            {
                additionalProperties: false,
                properties: {
                    /** The Tailwind entry stylesheet (its theme, its imports). */
                    stylesheet: { type: 'string' },
                },
                type: 'object',
            },
        ],
    },
    create(context) {
        const option = context.options[0]?.stylesheet;
        if (!option) return {};
        const stylesheet = path.resolve(context.cwd ?? process.cwd(), option);
        /** The class strings found, with their node. */
        const found = [];

        /** Every string in an argument (a ternary's, `x && '…'`, arrays). */
        const collect = (node) => {
            if (!node) return;
            switch (node.type) {
                case 'Literal':
                    if (typeof node.value === 'string') found.push(node);
                    return;
                case 'ArrayExpression':
                    node.elements.forEach(collect);
                    return;
                case 'ConditionalExpression':
                    collect(node.consequent);
                    collect(node.alternate);
                    return;
                case 'LogicalExpression':
                    collect(node.right);
                    return;
                case 'ObjectExpression':
                    for (const p of node.properties) {
                        if (p.type === 'Property') collect(p.value);
                    }
                    return;
                default:
            }
        };

        return {
            CallExpression(node) {
                if (
                    node.callee.type === 'Identifier' &&
                    CALLEES.has(node.callee.name)
                ) {
                    node.arguments.forEach(collect);
                }
            },
            'Program:exit'() {
                if (!found.length) return;
                const classes = found.flatMap((n) =>
                    n.value.split(/\s+/).filter(Boolean),
                );
                const better = suggestions(stylesheet, classes);
                if (!Object.keys(better).length) return;
                const sourceCode = context.sourceCode ?? context.getSourceCode();
                for (const node of found) {
                    const parts = node.value.split(/(\s+)/);
                    for (const part of parts) {
                        const to = better[part];
                        if (!to) continue;
                        context.report({
                            data: { from: part, to },
                            fix(fixer) {
                                const raw = sourceCode.getText(node);
                                const quote = raw[0];
                                const value = parts
                                    .map((p) => better[p] ?? p)
                                    .join('');
                                return fixer.replaceText(
                                    node,
                                    `${quote}${value}${quote}`,
                                );
                            },
                            messageId: 'canonical',
                            node,
                        });
                    }
                }
            },
        };
    },
};
