import { useEffect, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';

import {
    type SourceKind,
    sourceSchema,
    type SourceValues,
} from '@busypeople/lib/documents/embed-source';
import { Button } from '@busypeople/ui/components/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@busypeople/ui/components/dialog';
import { Form, FormSubmit, FormTextarea } from '@busypeople/ui/components/form';
import { RenderedSource } from '@busypeople/ui/components/rich-text-editor-rendered';
import {
    ToggleGroup,
    ToggleGroupItem,
} from '@busypeople/ui/components/toggle-group';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

import { zodResolver } from '@hookform/resolvers/zod';
import {
    Code,
    Eye,
    Maximize2,
    Minimize2,
    Rows2,
    ZoomIn,
    ZoomOut,
} from 'lucide-react';

/** What the dialog shows. */
type View = 'both' | 'code' | 'preview';

/** The preview's zoom: from half to four times its fitted size. */
const ZOOM_MIN = 0.5;
const ZOOM_MAX = 4;
const ZOOM_STEP = 1.25;

/** How long the preview waits for the typing to pause. */
const PREVIEW_DELAY_MS = 300;

/**
 * Edits a diagram's Mermaid source or a formula's LaTeX: the code, its
 * drawing as it's typed, or both (the code on top), in a dialog that can
 * take almost the whole page. Saved only when not blank and within the server's
 * length.
 */
export function SourceDialog({
    initial,
    kind,
    onOpenChange,
    onSave,
    open,
}: {
    initial: string;
    kind: SourceKind;
    onOpenChange: (open: boolean) => void;
    onSave: (source: string) => void;
    open: boolean;
}) {
    const { __, __p } = useI18N();
    const form = useForm<SourceValues>({
        defaultValues: { source: initial },
        resolver: zodResolver(sourceSchema(kind)),
    });
    const source = useWatch({ control: form.control, name: 'source' });
    const [preview, setPreview] = useState(initial);
    // Code, its drawing, or both (the code on top); almost the whole
    // page when full: the margin left closes it, as around any dialog.
    const [view, setView] = useState<View>('both');
    const [full, setFull] = useState(false);
    // 1: the drawing fitted to the preview.
    const [zoom, setZoom] = useState(1);
    useEffect(() => {
        const timer = window.setTimeout(
            () => setPreview(source),
            PREVIEW_DELAY_MS,
        );
        return () => window.clearTimeout(timer);
    }, [source]);

    const title =
        kind === 'diagram'
            ? __('Mermaid diagram')
            : kind === 'mathBlock'
              ? __('Math block')
              : __('Inline math');
    const showCode = view !== 'preview';
    const showPreview = view !== 'code';
    const toolLabel = full ? __('Exit full screen') : __('Full screen');
    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent
                className={cn(
                    'flex',
                    'flex-col',
                    full
                        ? cn(
                              'h-[calc(100dvh-4rem)]',
                              'max-h-[calc(100dvh-4rem)]',
                              'sm:max-w-[calc(100vw-4rem)]',
                              'w-[calc(100vw-4rem)]',
                          )
                        : 'sm:max-w-3xl',
                )}
                data-full={full || undefined}
                data-slot="rich-text-editor-source-dialog"
            >
                <DialogHeader>
                    <DialogTitle>{title}</DialogTitle>
                    <DialogDescription>
                        {kind === 'diagram'
                            ? __(
                                  'Write the diagram in Mermaid: flowcharts, sequences, timelines…',
                              )
                            : __('Write the formula in LaTeX.')}
                    </DialogDescription>
                </DialogHeader>
                <div
                    className={cn(
                        'flex',
                        'gap-2',
                        'items-center',
                        'justify-between',
                    )}
                >
                    <ToggleGroup
                        aria-label={__p('editor-source', 'View')}
                        type="single"
                        value={view}
                        onValueChange={(next) => next && setView(next as View)}
                    >
                        <ToggleGroupItem
                            className={cn(
                                '[&_svg]:size-3.5',
                                'gap-1.5',
                                'h-7',
                                'px-2.5',
                                'text-xs',
                                'whitespace-nowrap',
                            )}
                            value="code"
                        >
                            <Code />
                            {__p('editor-source', 'Code')}
                        </ToggleGroupItem>
                        <ToggleGroupItem
                            className={cn(
                                '[&_svg]:size-3.5',
                                'gap-1.5',
                                'h-7',
                                'px-2.5',
                                'text-xs',
                                'whitespace-nowrap',
                            )}
                            value="preview"
                        >
                            <Eye />
                            {__p('editor-source', 'Preview')}
                        </ToggleGroupItem>
                        <ToggleGroupItem
                            className={cn(
                                '[&_svg]:size-3.5',
                                'gap-1.5',
                                'h-7',
                                'px-2.5',
                                'text-xs',
                                'whitespace-nowrap',
                            )}
                            value="both"
                        >
                            <Rows2 />
                            {__p('editor-source', 'Both')}
                        </ToggleGroupItem>
                    </ToggleGroup>
                    <Button
                        aria-label={toolLabel}
                        aria-pressed={full}
                        size="icon-sm"
                        title={toolLabel}
                        type="button"
                        variant="ghost"
                        onClick={() => setFull((f) => !f)}
                    >
                        {full ? <Minimize2 /> : <Maximize2 />}
                    </Button>
                </div>
                <Form
                    className={cn(
                        'flex',
                        'flex-1',
                        'flex-col',
                        'gap-4',
                        'min-h-0',
                    )}
                    form={form}
                    onSubmit={(values) => {
                        onSave(values.source.trim());
                        onOpenChange(false);
                    }}
                >
                    {/* Hidden, not removed: its value and errors stay. */}
                    <FormTextarea
                        className={cn(
                            !showCode && 'hidden',
                            full && 'flex-1',
                            full && 'min-h-0',
                            full && '*:data-[slot=textarea]:flex-1',
                        )}
                        control={form.control}
                        controlClassName={cn(
                            'font-mono',
                            'text-sm',
                            full ? 'h-full resize-none' : 'min-h-40',
                        )}
                        label={__p('editor-source', 'Source')}
                        name="source"
                        required
                        rows={kind === 'mathInline' ? 3 : 10}
                    />
                    {showPreview && (
                        <div
                            className={cn(
                                'relative',
                                full
                                    ? 'flex-1 min-h-0'
                                    : showCode
                                      ? 'h-72'
                                      : 'h-[60vh]',
                            )}
                        >
                            <div
                                aria-label={__p('editor-source', 'Preview')}
                                className={cn(
                                    'bg-muted/30',
                                    'border',
                                    'h-full',
                                    'overflow-auto',
                                    'p-4',
                                    'rounded-md',
                                )}
                                data-slot="rich-text-editor-source-preview"
                                data-zoom={zoom}
                                role="figure"
                            >
                                {/* Fitted to the box; zoomed in, it grows
                                    and scrolls. */}
                                <div
                                    className={cn(
                                        'flex',
                                        'items-center',
                                        'justify-center',
                                        'min-h-full',
                                        'min-w-full',
                                    )}
                                    style={
                                        kind === 'diagram'
                                            ? {
                                                  height: `${zoom * 100}%`,
                                                  width: `${zoom * 100}%`,
                                              }
                                            : { fontSize: `${zoom * 1.5}em` }
                                    }
                                >
                                    <RenderedSource
                                        className={cn(
                                            kind === 'diagram' && 'h-full',
                                            kind === 'diagram' && 'w-full',
                                        )}
                                        display={kind !== 'mathInline'}
                                        fit={kind === 'diagram'}
                                        kind={
                                            kind === 'diagram'
                                                ? 'diagram'
                                                : 'math'
                                        }
                                        source={preview}
                                    />
                                </div>
                            </div>
                            <div
                                aria-label={__p('editor-source', 'Zoom')}
                                className={cn(
                                    'absolute',
                                    'bg-background/90',
                                    'border',
                                    'bottom-2',
                                    'flex',
                                    'gap-0.5',
                                    'items-center',
                                    'p-0.5',
                                    'right-2',
                                    'rounded-md',
                                    'shadow-sm',
                                )}
                                role="group"
                            >
                                <Button
                                    aria-label={__('Zoom out')}
                                    disabled={zoom <= ZOOM_MIN}
                                    size="icon-xs"
                                    title={__('Zoom out')}
                                    type="button"
                                    variant="ghost"
                                    onClick={() =>
                                        setZoom((z) =>
                                            Math.max(ZOOM_MIN, z / ZOOM_STEP),
                                        )
                                    }
                                >
                                    <ZoomOut />
                                </Button>
                                <Button
                                    className={cn(
                                        'h-6',
                                        'px-1.5',
                                        'tabular-nums',
                                        'text-xs',
                                    )}
                                    size="sm"
                                    title={__p('editor-source', 'Fit')}
                                    type="button"
                                    variant="ghost"
                                    onClick={() => setZoom(1)}
                                >
                                    {zoom === 1
                                        ? __p('editor-source', 'Fit')
                                        : `${Math.round(zoom * 100)} %`}
                                </Button>
                                <Button
                                    aria-label={__('Zoom in')}
                                    disabled={zoom >= ZOOM_MAX}
                                    size="icon-xs"
                                    title={__('Zoom in')}
                                    type="button"
                                    variant="ghost"
                                    onClick={() =>
                                        setZoom((z) =>
                                            Math.min(ZOOM_MAX, z * ZOOM_STEP),
                                        )
                                    }
                                >
                                    <ZoomIn />
                                </Button>
                            </div>
                        </div>
                    )}
                    <DialogFooter>
                        <Button
                            type="button"
                            variant="ghost"
                            onClick={() => onOpenChange(false)}
                        >
                            {__('Cancel')}
                        </Button>
                        <FormSubmit>{__('Save')}</FormSubmit>
                    </DialogFooter>
                </Form>
            </DialogContent>
        </Dialog>
    );
}
