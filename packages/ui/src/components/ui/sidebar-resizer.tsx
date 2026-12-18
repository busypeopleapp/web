import * as React from 'react';

import useI18N from '@busypeople/ui/hooks/i18n/use';
import useSidebar from '@busypeople/ui/hooks/sidebar/use';
import {
    clampSidebarWidth,
    SIDEBAR_DEFAULT_WIDTH,
    SIDEBAR_MAX_WIDTH,
    SIDEBAR_MIN_WIDTH,
} from '@busypeople/ui/lib/sidebar-width';
import { cn } from '@busypeople/ui/lib/utils';

/** How far an arrow key moves the edge, in pixels. */
const KEY_STEP = 16;

/**
 * The desktop sidebar's right edge, to drag to another width (or move with
 * the arrow keys); a double click puts the default back. Only while the
 * sidebar is open. `onResizing` tells a drag is going on, for the sidebar
 * to follow without its transition.
 */
export function SidebarResizer({
    onResize,
    onResizing,
    width,
}: {
    onResize: (width: number) => void;
    onResizing: (resizing: boolean) => void;
    width: number;
}) {
    const { __ } = useI18N();
    const { state } = useSidebar();
    const dragging = React.useRef(false);
    if (state !== 'expanded') return null;

    const stop = () => {
        dragging.current = false;
        onResizing(false);
    };

    return (
        <div
            aria-label={__('Resize the sidebar')}
            aria-orientation="vertical"
            aria-valuemax={SIDEBAR_MAX_WIDTH}
            aria-valuemin={SIDEBAR_MIN_WIDTH}
            aria-valuenow={width}
            className={cn(
                '-translate-x-1/2',
                'after:absolute',
                'after:bg-transparent',
                'after:inset-y-0',
                'after:left-1/2',
                'after:transition-colors',
                'after:w-0.5',
                'cursor-col-resize',
                'fixed',
                'focus-visible:after:bg-ring',
                'hidden',
                'hover:after:bg-sidebar-border',
                'inset-y-0',
                'lg:block',
                'outline-none',
                'touch-none',
                'w-2',
                'z-20',
            )}
            data-slot="sidebar-resizer"
            role="separator"
            style={{ left: width }}
            tabIndex={0}
            title={__('Drag to resize, double-click to reset')}
            onDoubleClick={() => onResize(SIDEBAR_DEFAULT_WIDTH)}
            onKeyDown={(e) => {
                const step =
                    e.key === 'ArrowLeft'
                        ? -KEY_STEP
                        : e.key === 'ArrowRight'
                          ? KEY_STEP
                          : 0;
                if (!step) return;
                e.preventDefault();
                onResize(clampSidebarWidth(width + step));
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
                onResizing(true);
            }}
            onPointerMove={(e) => {
                if (!dragging.current) return;
                // The sidebar starts at the window's left edge.
                onResize(clampSidebarWidth(e.clientX));
            }}
            onPointerUp={stop}
        />
    );
}
