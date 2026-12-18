import React from 'react';

import type { IDashboardPage } from '@busypeople/ui/hooks/dashboard/context';
import useDashboard from '@busypeople/ui/hooks/dashboard/use';

/**
 * Apply page metadata (title, description, breadcrumb, actions) to the
 * surrounding `Dashboard` layout for as long as the calling component is
 * mounted. On unmount, the metadata is cleared after `HEADER_HOLD_MS`,
 * unless another page set its own by then: going from page to page, the
 * header changes once instead of blinking empty while the next page loads.
 *
 * Updates are debounced via a JSON snapshot of the serializable parts, so
 * passing inline arrays is safe — only meaningful changes re-render the
 * dashboard header. Functions and components in the metadata (icons,
 * onClick handlers) are *not* part of the snapshot, so changing them
 * without changing the rest will not refresh the header.
 */
/** How long a header outlives its page, waiting for the next one's. */
export const HEADER_HOLD_MS = 500;

// Which effect run last set each dashboard's header (keyed by one of its
// setters): a held clear only applies if nobody took over since.
const owners = new WeakMap<object, symbol>();

const useDashboardPage = (page: IDashboardPage): void => {
    const {
        setActions,
        setBare,
        setBreadcrumb,
        setCompact,
        setDescription,
        setTitle,
        setViews,
    } = useDashboard();

    const snapshot = React.useMemo(
        () =>
            JSON.stringify({
                actions: page.actions?.map((a) => ({
                    className: a.className,
                    href: a.href,
                    label: a.label,
                })),
                bare: page.bare,
                // Icons by name: a component is no JSON.
                breadcrumb: page.breadcrumb?.map((b) => ({
                    copy: b.copy,
                    href: b.href,
                    icon: b.icon && (b.icon.displayName ?? b.icon.name),
                    label: b.label,
                })),
                compact: page.compact,
                description: page.description,
                title: page.title,
                views: page.views?.map((v) => ({
                    active: v.active,
                    href: v.href,
                    label: v.label,
                })),
            }),
        [
            page.actions,
            page.bare,
            page.breadcrumb,
            page.compact,
            page.description,
            page.title,
            page.views,
        ],
    );

    React.useEffect(() => {
        const owner = Symbol('page');
        owners.set(setTitle, owner);
        setTitle(page.title ?? null);
        setDescription(page.description ?? null);
        setBreadcrumb(page.breadcrumb ?? null);
        setActions(page.actions ?? null);
        setViews(page.views ?? null);
        setBare(!!page.bare);
        setCompact(!!page.compact);
        return () => {
            setTimeout(() => {
                if (owners.get(setTitle) !== owner) return;
                owners.delete(setTitle);
                setTitle(null);
                setDescription(null);
                setBreadcrumb(null);
                setActions(null);
                setViews(null);
                setBare(false);
                setCompact(false);
            }, HEADER_HOLD_MS);
        };
        // Snapshot captures the meaningful identity of `page`; stable setters
        // come from a memoized provider value.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [
        /* effect dep */ snapshot,
        setTitle,
        setDescription,
        setBreadcrumb,
        setActions,
        setViews,
        setBare,
        setCompact,
    ]);
};

export default useDashboardPage;
