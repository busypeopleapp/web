import * as React from 'react';

import { describeError } from '@busypeople/lib/error/describe';
import { Button } from '@busypeople/ui/components/button';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import type { IPDFDocument } from '@busypeople/ui/lib/pdf-document';
import { cn } from '@busypeople/ui/lib/utils';

import { MoveHorizontal, ZoomIn, ZoomOut } from 'lucide-react';

interface IFileViewerPDFProps {
    name: string;
    /** It can't show. */
    onProblem: (problem: 'broken' | 'password') => void;
    /** It shows: its scrolling element. */
    onReady: (scroller: HTMLElement) => void;
    /** Where its content is, in the page. */
    url: string;
}

/**
 * A PDF: all its pages, to scroll and zoom, drawn as they come near. What
 * draws them is only loaded here.
 */
function FileViewerPDF({ name, onProblem, onReady, url }: IFileViewerPDFProps) {
    const { __ } = useI18N();
    const { getLogger } = useLogger();
    const container = React.useRef<HTMLDivElement>(null);
    const pages = React.useRef<HTMLDivElement>(null);
    const [pdf, setPDF] = React.useState<IPDFDocument | null>(null);
    const [page, setPage] = React.useState(1);
    const [scale, setScale] = React.useState(1);

    const failed = React.useEffectEvent(
        (err: unknown, problem: 'broken' | 'password') => {
            getLogger('@busypeople/ui/components/ui/file-viewer-pdf').debug(
                'failed to show a PDF',
                { error: describeError(err) },
            );
            onProblem(problem);
        },
    );
    const ready = React.useEffectEvent(onReady);
    const pageLabel = React.useEffectEvent((n: number) => __('Page %d', n));

    React.useEffect(() => {
        const closed = new AbortController();
        const { signal } = closed;
        const show = async () => {
            const [lib, data] = await Promise.all([
                import('@busypeople/ui/lib/pdf-document'),
                fetch(url).then((res) => res.arrayBuffer()),
            ]);
            if (signal.aborted || !container.current || !pages.current) return;
            try {
                const opened = await lib.openPDF({
                    container: container.current,
                    data,
                    onPage: setPage,
                    onScale: setScale,
                    pageLabel: (n) => pageLabel(n),
                    pages: pages.current,
                    signal,
                });
                if (signal.aborted) return;
                setPDF(opened);
            } catch (err) {
                if (!signal.aborted) failed(err, lib.pdfProblem(err));
            }
        };
        show().catch((err: unknown) => {
            if (!signal.aborted) failed(err, 'broken');
        });
        return () => closed.abort();
    }, [url]);

    // Once visible: it can take the focus then.
    React.useEffect(() => {
        if (pdf && container.current) ready(container.current);
    }, [pdf]);

    const keys: Record<string, (() => void) | undefined> = {
        '0': () => pdf?.fit(),
        '+': () => pdf?.zoom(1),
        '-': () => pdf?.zoom(-1),
        '=': () => pdf?.zoom(1),
    };

    return (
        <>
            {pdf && (
                <div
                    className={cn(
                        'border-b',
                        'flex',
                        'gap-1',
                        'items-center',
                        'px-4',
                        'py-1',
                        'text-sm',
                    )}
                >
                    <span className={cn('flex-1', 'tabular-nums')}>
                        {__('Page %1$d of %2$d', page, pdf.pages)}
                    </span>
                    <Button
                        aria-label={__('Zoom out')}
                        size="icon-sm"
                        title={__('Zoom out')}
                        variant="ghost"
                        onClick={() => pdf.zoom(-1)}
                    >
                        <ZoomOut />
                    </Button>
                    <span
                        className={cn(
                            'min-w-12',
                            'tabular-nums',
                            'text-center',
                        )}
                    >
                        {`${Math.round(scale * 100)}%`}
                    </span>
                    <Button
                        aria-label={__('Zoom in')}
                        size="icon-sm"
                        title={__('Zoom in')}
                        variant="ghost"
                        onClick={() => pdf.zoom(1)}
                    >
                        <ZoomIn />
                    </Button>
                    <Button
                        aria-label={__('Fit to width')}
                        size="icon-sm"
                        title={__('Fit to width')}
                        variant="ghost"
                        onClick={pdf.fit}
                    >
                        <MoveHorizontal />
                    </Button>
                </div>
            )}
            <div className={cn('bg-muted', 'flex-1', 'min-h-0', 'relative')}>
                {/* PDF.js wants it absolute, and the pages in a child. */}
                <div
                    aria-label={name}
                    className={cn(
                        'absolute',
                        'focus-visible:ring-2',
                        'focus-visible:ring-inset',
                        'focus-visible:ring-ring',
                        'inset-0',
                        'outline-none',
                        'overflow-auto',
                        'pt-3',

                        !pdf && 'invisible',
                    )}
                    data-slot="file-viewer-pdf"
                    ref={container}
                    role="region"
                    tabIndex={0}
                    onKeyDown={(e) => {
                        const act = keys[e.key];
                        if (!act || e.altKey || e.ctrlKey || e.metaKey) return;
                        e.preventDefault();
                        act();
                    }}
                >
                    <div ref={pages} />
                </div>
            </div>
        </>
    );
}

export { FileViewerPDF };
