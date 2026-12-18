import type { CSSProperties } from 'react';

import { useTheme } from '@busypeople/ui/hooks/theme/use';
import { cn } from '@busypeople/ui/lib/utils';

import { Toaster as Sonner, type ToasterProps } from 'sonner';

/**
 * The app's toasts (sonner), in the app's theme and colors. Mounted once;
 * shown with `toast()`, `toast.success()` or `toast.error()` from `sonner`.
 */
function Toaster(props: ToasterProps) {
    const { theme } = useTheme();
    return (
        <Sonner
            className={cn('toaster', 'group')}
            richColors
            style={
                {
                    '--normal-bg': 'var(--popover)',
                    '--normal-border': 'var(--border)',
                    '--normal-text': 'var(--popover-foreground)',
                    // Still clickable over a modal dialog or panel, which
                    // turns the pointer off for the rest of the page.
                    pointerEvents: 'auto',
                } as CSSProperties
            }
            theme={theme}
            {...props}
        />
    );
}

export { Toaster };
