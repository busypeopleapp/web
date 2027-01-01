import * as React from 'react';

import {
    type IViewedText,
    readText,
    TEXT_SHOWN_BYTES,
    textLanguage,
} from '@busypeople/lib/files/viewer';
import { formatBytes } from '@busypeople/lib/numbers/format';
import {
    HighlightedText,
    type IHighlightNode,
} from '@busypeople/ui/components/highlighted-text';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

interface IFileViewerTextProps {
    mimeType: string;
    name: string;
    /** It isn't a text, or can't be read. */
    onProblem: (problem: 'broken' | 'not-text') => void;
    /** It shows: its scrolling element. */
    onReady: (scroller: HTMLElement) => void;
    /** Where its content is, in the page. */
    url: string;
}

/**
 * A text as it is, its long lines wrapped, highlighted when its language is
 * known. Never as HTML: anyone may have sent it. Only the beginning of a
 * long one.
 */
function FileViewerText({
    mimeType,
    name,
    onProblem,
    onReady,
    url,
}: IFileViewerTextProps) {
    const { __ } = useI18N();
    const [shown, setShown] = React.useState<IViewedText | null>(null);
    const [nodes, setNodes] = React.useState<IHighlightNode[] | null>(null);
    const scroller = React.useRef<HTMLDivElement>(null);
    const problem = React.useEffectEvent(onProblem);
    const ready = React.useEffectEvent(onReady);
    const language = textLanguage(mimeType, name);

    React.useEffect(() => {
        let cancelled = false;
        const read = async () => {
            const text = await fetch(url)
                .then((res) => res.blob())
                .then((blob) => readText(blob));
            if (cancelled) return;
            if (!text) {
                problem('not-text');
                return;
            }
            setShown(text);
            if (!language) return;
            // Its colors can wait, or not come.
            const highlighted =
                await import('@busypeople/ui/lib/highlight-text')
                    .then((lib) => lib.highlightText(text.text, language))
                    .catch(() => null);
            if (!cancelled) setNodes(highlighted);
        };
        read().catch(() => {
            if (!cancelled) problem('broken');
        });
        return () => {
            cancelled = true;
        };
    }, [language, url]);

    const isShown = shown !== null;
    React.useEffect(() => {
        if (isShown && scroller.current) ready(scroller.current);
    }, [isShown]);

    if (!shown) return null;
    return (
        <>
            {shown.cut && (
                <p
                    className={cn(
                        'bg-muted',
                        'border-b',
                        'px-4',
                        'py-2',
                        'text-sm',
                    )}
                    role="note"
                >
                    {__(
                        'This file is long: only its first %s show. Download it to read it all.',
                        formatBytes(TEXT_SHOWN_BYTES),
                    )}
                </p>
            )}
            <div
                aria-label={name}
                className={cn(
                    'flex-1',
                    'focus-visible:ring-2',
                    'focus-visible:ring-inset',
                    'focus-visible:ring-ring',
                    'min-h-0',
                    'outline-none',
                    'overflow-auto',
                    'p-4',
                )}
                ref={scroller}
                role="region"
                tabIndex={0}
            >
                <pre
                    className={cn(
                        'font-mono',
                        'text-sm',
                        'whitespace-pre-wrap',
                        'wrap-anywhere',
                    )}
                    data-slot="file-viewer-code"
                >
                    {nodes ? <HighlightedText nodes={nodes} /> : shown.text}
                </pre>
            </div>
        </>
    );
}

export { FileViewerText };
