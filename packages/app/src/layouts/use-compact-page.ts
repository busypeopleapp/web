import type {
    IDashboardAction,
    IDashboardPage,
} from '@busypeople/ui/hooks/dashboard/context';
import useDashboardPage from '@busypeople/ui/hooks/dashboard/use-page';
import useHeader from '@busypeople/ui/hooks/header/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

import { PanelTopClose, PanelTopOpen } from 'lucide-react';

/** A header toggle's look: a ghost button, not the page's main action. */
export const QUIET_ACTION = cn(
    'bg-transparent',
    'hover:bg-accent',
    'shadow-none',
    'text-muted-foreground',
);

/**
 * The button switching the slim header and the large one, after a page's
 * actions: the same quiet look on every page that has it. The choice is
 * the same for every page (see `useHeader`).
 */
export function useCompactToggle(): IDashboardAction {
    const { __ } = useI18N();
    const { compact, setCompact } = useHeader();
    // Discreet: a display choice, not the page's work.
    return compact
        ? {
              className: QUIET_ACTION,
              icon: PanelTopOpen,
              label: __('Full header'),
              onClick: () => setCompact(false),
          }
        : {
              className: QUIET_ACTION,
              icon: PanelTopClose,
              label: __('Compact header'),
              onClick: () => setCompact(true),
          };
}

/**
 * `useDashboardPage` with the slim header or the large one, as chosen for
 * every page on this device, and the button switching them after the
 * page's actions.
 */
export function useCompactPage(page: IDashboardPage): void {
    const { compact } = useHeader();
    const toggle = useCompactToggle();
    useDashboardPage({
        ...page,
        actions: [...(page.actions ?? []), toggle],
        // Slim: the breadcrumb only, so a page without one keeps its name.
        breadcrumb:
            page.breadcrumb ??
            (compact && typeof page.title === 'string'
                ? [{ label: page.title }]
                : undefined),
        compact,
    });
}
