import { useContext, useEffect, useState } from 'react';

import useI18N from '@busypeople/ui/hooks/i18n/use';
import { ThemeContext } from '@busypeople/ui/hooks/theme/context';
import { renderMath } from '@busypeople/ui/lib/render-math';
import { renderMermaid } from '@busypeople/ui/lib/render-mermaid';
import { cn } from '@busypeople/ui/lib/utils';

type Drawing =
    | { error: string; kind: 'error' }
    | { html: string; kind: 'html' }
    | { kind: 'loading' };

/**
 * A Mermaid diagram or a LaTeX formula, drawn from its source (the
 * renderers read when first needed); why it can't be drawn, else. A
 * diagram follows the page's theme.
 */
export function RenderedSource({
    className,
    display = true,
    fit = false,
    kind,
    source,
}: {
    className?: string;
    /** A formula on its own line (or inside text). */
    display?: boolean;
    /** A diagram grown or shrunk to its box (Mermaid caps its width). */
    fit?: boolean;
    kind: 'diagram' | 'math';
    source: string;
}) {
    const { __ } = useI18N();
    const theme = useContext(ThemeContext)?.theme;
    const [drawing, setDrawing] = useState<Drawing>({ kind: 'loading' });

    useEffect(() => {
        if (!source.trim()) return;
        let cancelled = false;
        const dark = document.documentElement.classList.contains('dark');
        const draw =
            kind === 'diagram'
                ? renderMermaid(source, dark).then((r): Drawing =>
                      'svg' in r
                          ? { html: r.svg, kind: 'html' }
                          : { error: r.error, kind: 'error' },
                  )
                : renderMath(source, display).then((html): Drawing => ({
                      html,
                      kind: 'html',
                  }));
        draw.then(
            (next) => {
                if (!cancelled) setDrawing(next);
            },
            (err: unknown) => {
                if (!cancelled) {
                    setDrawing({ error: String(err), kind: 'error' });
                }
            },
        );
        return () => {
            cancelled = true;
        };
    }, [display, kind, source, /* effect dep */ theme]);

    if (!source.trim()) {
        return (
            <span className={cn('text-muted-foreground', 'text-sm')}>
                {kind === 'diagram' ? __('Empty diagram') : __('Empty formula')}
            </span>
        );
    }
    if (drawing.kind === 'error') {
        return (
            <span
                className={cn(
                    'font-mono',
                    'text-destructive',
                    'text-xs',
                    'whitespace-pre-wrap',
                )}
                data-slot="rendered-source-error"
                role="alert"
            >
                {kind === 'diagram'
                    ? __('This diagram can’t be drawn: %s', drawing.error)
                    : drawing.error}
            </span>
        );
    }
    if (drawing.kind === 'loading') {
        return (
            <span className={cn('text-muted-foreground', 'text-sm')}>
                {__('Drawing…')}
            </span>
        );
    }
    return (
        <span
            className={cn(
                display && 'block',
                display && 'max-w-full',
                display && 'overflow-x-auto',
                fit
                    ? cn(
                          '[&_svg]:h-full!',
                          '[&_svg]:max-w-none!',
                          '[&_svg]:w-full!',
                      )
                    : cn('[&_svg]:h-auto', '[&_svg]:max-w-full'),
                className,
            )}
            // Mermaid in strict mode and KaTeX without `trust` write only
            // their own markup.
            dangerouslySetInnerHTML={{ __html: drawing.html }}
            data-slot="rendered-source"
        />
    );
}
