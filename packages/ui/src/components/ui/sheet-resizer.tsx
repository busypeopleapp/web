import * as React from 'react';

import useI18N from '@busypeople/ui/hooks/i18n/use';
import {
    SHEET_MIN_WIDTH,
    sheetMaxWidth,
    type SheetWidth,
} from '@busypeople/ui/hooks/sheet/use-width';
import { cn } from '@busypeople/ui/lib/utils';

/** How far an arrow key moves the edge, in pixels. */
const KEY_STEP = 16;

interface ISheetResizerProps {
    /** The panel's width, from `useSheetWidth`. */
    sheet: SheetWidth;
}

/**
 * The left edge of a right side panel, to drag to another width (or move
 * with the arrow keys); a double click puts the default back. Not on phones.
 * Rendered last in the `SheetContent`, whose `style` takes the width: first,
 * it would get the focus when the panel opens.
 */
export function SheetResizer({ sheet }: ISheetResizerProps) {
    const { __ } = useI18N();
    const dragging = React.useRef(false);
    // The width dragged to; null until it moves.
    const dragged = React.useRef<null | number>(null);

    const stop = () => {
        if (!dragging.current) return;
        dragging.current = false;
        if (dragged.current !== null) sheet.save(dragged.current);
    };

    return (
        <div
            aria-label={__('Resize the panel')}
            aria-orientation="vertical"
            aria-valuemax={sheetMaxWidth()}
            aria-valuemin={SHEET_MIN_WIDTH}
            aria-valuenow={sheet.width}
            className={cn(
                'after:absolute',
                'after:bg-transparent',
                'after:inset-y-0',
                'after:left-1/2',
                'after:transition-colors',
                'after:w-0.5',
                'cursor-col-resize',
                // Not scrolled with the panel.
                'fixed',
                'focus-visible:after:bg-ring',
                'hidden',
                'hover:after:bg-ring',
                'inset-y-0',
                'outline-none',
                'sm:block',
                'touch-none',
                'translate-x-1/2',
                'w-2',
                'z-10',
            )}
            data-slot="sheet-resizer"
            role="separator"
            style={{ right: sheet.cssWidth }}
            tabIndex={0}
            title={__('Drag to resize, double-click to reset')}
            onDoubleClick={sheet.reset}
            onKeyDown={(e) => {
                const step =
                    e.key === 'ArrowLeft'
                        ? KEY_STEP
                        : e.key === 'ArrowRight'
                          ? -KEY_STEP
                          : 0;
                if (!step) return;
                e.preventDefault();
                sheet.save(sheet.resize(sheet.width + step));
            }}
            onLostPointerCapture={stop}
            onPointerDown={(e) => {
                if (e.button !== 0) return;
                e.preventDefault();
                try {
                    e.currentTarget.setPointerCapture(e.pointerId);
                } catch {
                    // Followed without capture.
                }
                dragging.current = true;
                dragged.current = null;
            }}
            onPointerMove={(e) => {
                if (!dragging.current) return;
                // The panel ends at the window's right edge.
                dragged.current = sheet.resize(window.innerWidth - e.clientX);
            }}
            onPointerUp={stop}
        />
    );
}
