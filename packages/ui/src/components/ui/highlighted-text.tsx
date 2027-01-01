import type { ReactNode } from 'react';

/** A node of a highlighted tree (hast), as lowlight gives it. */
interface IHighlightNode {
    children?: IHighlightNode[];
    properties?: { className?: string[] };
    type: string;
    value?: string;
}

function renderNodes(nodes: IHighlightNode[] = []): ReactNode[] {
    return nodes.map((node, i) => {
        if (node.type === 'text') return node.value ?? '';
        if (node.type !== 'element') return null;
        return (
            <span className={node.properties?.className?.join(' ')} key={i}>
                {renderNodes(node.children)}
            </span>
        );
    });
}

/** A highlighted tree as React: spans with highlight.js classes. */
function HighlightedText({ nodes }: { nodes: IHighlightNode[] }) {
    return renderNodes(nodes);
}

export { HighlightedText, type IHighlightNode };
