import 'highlight.js/styles/github-dark.css';

import { useMemo } from 'react';

import { CopyButton } from '@busypeople/ui/components/copy-button';
import {
    HighlightedText,
    type IHighlightNode,
} from '@busypeople/ui/components/highlighted-text';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { lowlight } from '@busypeople/ui/lib/rich-text-languages';
import { cn } from '@busypeople/ui/lib/utils';

interface IMarkdownViewProps {
    className?: string;
    markdown: string;
}

/** Markdown, highlighted and read-only, with a button to copy it. */
export function MarkdownView({ className, markdown }: IMarkdownViewProps) {
    const { __ } = useI18N();
    const nodes = useMemo(
        () =>
            lowlight.highlight('markdown', markdown)
                .children as IHighlightNode[],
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
                    <code className={cn('bg-transparent')}>
                        <HighlightedText nodes={nodes} />
                    </code>
                </pre>
            </div>
        </div>
    );
}
