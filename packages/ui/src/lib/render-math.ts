/**
 * Writes a LaTeX formula as HTML (KaTeX, read when first needed, its styles
 * with it). Errors are shown in the formula itself, in red; nothing the
 * formula holds can run (no `\href`, `\htmlClass`…).
 */
export async function renderMath(
    latex: string,
    display: boolean,
): Promise<string> {
    const [{ default: katex }] = await Promise.all([
        import('katex'),
        import('katex/dist/katex.min.css'),
    ]);
    return katex.renderToString(latex, {
        displayMode: display,
        output: 'htmlAndMathml',
        throwOnError: false,
        trust: false,
    });
}
