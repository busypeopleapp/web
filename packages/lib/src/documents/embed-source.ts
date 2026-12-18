import * as z from 'zod';

/** What a source dialog edits: a diagram's, or a formula's. */
export type SourceKind = 'diagram' | 'mathBlock' | 'mathInline';

/** The longest source the server takes, by kind. */
export const SOURCE_MAX: Record<SourceKind, number> = {
    diagram: 20_000,
    mathBlock: 10_000,
    mathInline: 2_000,
};

/** A source: not blank, within the server's length. */
export function sourceSchema(kind: SourceKind) {
    return z
        .object({ source: z.string().max(SOURCE_MAX[kind]) })
        .superRefine((values, ctx) => {
            // A blank source: reported as missing, the error map says it.
            if (values.source.trim() === '') {
                ctx.addIssue({
                    code: 'invalid_type',
                    expected: 'string',
                    input: undefined,
                    path: ['source'],
                });
            }
        });
}
export type SourceValues = z.infer<ReturnType<typeof sourceSchema>>;

/** What a new block starts with: a small example to change. */
export const SOURCE_EXAMPLES: Record<SourceKind, string> = {
    diagram:
        'flowchart LR\n    A[Idea] --> B{Ready?}\n    B -- Yes --> C[Ship it]\n    B -- No --> A',
    mathBlock: 'e^{i\\pi} + 1 = 0',
    mathInline: 'x^2',
};
