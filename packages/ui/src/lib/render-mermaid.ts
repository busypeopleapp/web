/** A diagram drawn, or why it couldn't be. */
export type MermaidResult = { error: string } | { svg: string };

let rendered = 0;
let theme: null | string = null;
/** The renders, one at a time: Mermaid's state is global. */
let queue: Promise<unknown> = Promise.resolve();

/**
 * Draws a Mermaid diagram as SVG, Mermaid read only when first needed (it
 * is big). Strict: no scripts, links or HTML labels from the source. The
 * theme follows the page's (dark or light).
 */
export function renderMermaid(
    source: string,
    dark: boolean,
): Promise<MermaidResult> {
    const next = queue.then(() => draw(source, dark));
    // A failure doesn't stop the ones after it.
    queue = next.catch(() => undefined);
    return next;
}

/** One render: its own id, its leftovers removed. */
async function draw(source: string, dark: boolean): Promise<MermaidResult> {
    const { default: mermaid } = await import('mermaid');
    const wanted = dark ? 'dark' : 'neutral';
    if (theme !== wanted) {
        mermaid.initialize({
            securityLevel: 'strict',
            startOnLoad: false,
            theme: wanted,
        });
        theme = wanted;
    }
    rendered += 1;
    const id = `busypeople-diagram-${rendered}`;
    try {
        const { svg } = await mermaid.render(id, source);
        return { svg };
    } catch (err) {
        return { error: err instanceof Error ? err.message : String(err) };
    } finally {
        // A failed render leaves its error drawing behind.
        document.getElementById(`d${id}`)?.remove();
    }
}
