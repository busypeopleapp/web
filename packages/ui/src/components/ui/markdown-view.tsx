import 'highlight.js/styles/github-dark.css';

import { type ReactNode, useMemo } from 'react';

import { CopyButton } from '@busypeople/ui/components/copy-button';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { lowlight } from '@busypeople/ui/lib/rich-text-languages';
import { cn } from '@busypeople/ui/lib/utils';

interface IMarkdownViewProps {
    className?: string;
    markdown: string;
}

/** A node of the highlighted tree (hast). */
interface IHastNode {
    children?: IHastNode[];
    properties?: { className?: string[] };
    type: string;
    value?: string;
}

/** The highlighted tree as React: spans with highlight.js classes. */
function renderHast(nodes: IHastNode[] = [], key = 'h'): ReactNode[] {
    return nodes.map((node, i) => {
        const id = `${key}-${i}`;
        if (node.type === 'text') return node.value ?? '';
        if (node.type !== 'element') return null;
        return (
            <span className={node.properties?.className?.join(' ')} key={id}>
                {renderHast(node.children, id)}
            </span>
        );
    });
}

/** Markdown, highlighted and read-only, with a button to copy it. */
export function MarkdownView({ className, markdown }: IMarkdownViewProps) {
    const { __ } = useI18N();
    const highlighted = useMemo(
        () =>
            renderHast(
                lowlight.highlight('markdown', markdown)
                    .children as IHastNode[],
            ),
        [markdown],
    );

    if (!markdown) {
        return (
            <p
                className={cn('text-muted-foreground', 'text-sm', className)}
                data-slot="markdown-view"
            >
                {__('Nothing written yet.')}
            </p>
        );
    }
    return (
        <div className={cn(className)} data-slot="markdown-view">
            <div className={cn('relative')}>
                <CopyButton
                    className={cn('absolute', 'right-2', 'top-2')}
                    size="sm"
                    value={markdown}
                />
                <pre
                    className={cn(
                        'bg-zinc-900',
                        'font-mono',
                        'overflow-x-auto',
                        'pl-4',
                        'pr-24',
                        'py-3',
                        'rounded-md',
                        'text-sm',
                        'text-zinc-100',
                        'whitespace-pre-wrap',
                    )}
                >
                    <code className={cn('bg-transparent')}>{highlighted}</code>
                </pre>
            </div>
        </div>
    );
}
