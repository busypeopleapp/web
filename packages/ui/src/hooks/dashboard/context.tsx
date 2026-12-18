import React from 'react';

import defaultValue from '@busypeople/ui/hooks/dashboard/default';

/** A single action button rendered in the page header (typically a link). */
export interface IDashboardAction {
    /** Extra classes to merge into the button. */
    className?: string;
    /** Shown but not usable; `reason` says why (tooltip). */
    disabled?: boolean;
    /** Target href if the action navigates. */
    href?: string;
    /** Optional leading icon. */
    icon?: React.ComponentType<{ className?: string }>;
    /**
     * Names the action when its label changes (a star toggled): its button
     * is kept, and the focus on it.
     */
    id?: string;
    /** Visible label / content. */
    label: React.ReactNode;
    /** Click handler if the action is not a link. */
    onClick?: () => void;
    /** Why the action is disabled, shown on hover. */
    reason?: string;
}

/**
 * One of a page's views (a list, its code…), switched from the header: a
 * link, the current one marked.
 */
export interface IDashboardView {
    /** The view shown now. */
    active?: boolean;
    href: string;
    /** Optional leading icon. */
    icon?: React.ComponentType<{ className?: string }>;
    label: string;
}

/** A single breadcrumb segment. The last segment is rendered as plain text. */
export interface IDashboardBreadcrumbItem {
    /**
     * Text copied to the clipboard when the segment is clicked, for example
     * a task number. The segment then shows a "copy" tooltip and flashes
     * once copied. Ignored when `href` makes the segment a link.
     */
    copy?: string;
    /** Optional href; when omitted the segment is rendered as plain text. */
    href?: string;
    /**
     * Its icon, before the label: the one the menu shows for it (a project's
     * icon, the chats'…). Give a stable component (see `getIcon`).
     */
    icon?: React.ComponentType<{ className?: string }>;
    /** Visible label. */
    label: React.ReactNode;
}

/** Atomic setters published by the dashboard provider to its descendants. */
export interface IDashboardContextValue {
    setActions: (actions: IDashboardAction[] | null) => void;
    setBare: (bare: boolean) => void;
    setBreadcrumb: (items: IDashboardBreadcrumbItem[] | null) => void;
    setCompact: (compact: boolean) => void;
    setDescription: (description: React.ReactNode | null) => void;
    setTitle: (title: React.ReactNode | null) => void;
    setViews: (views: IDashboardView[] | null) => void;
}

/** Page metadata applied by `useDashboardPage`. */
export interface IDashboardPage {
    actions?: IDashboardAction[];
    /**
     * The page draws its own header, edge to edge: no header, padding nor
     * glow from the dashboard (the title still names the window).
     */
    bare?: boolean;
    breadcrumb?: IDashboardBreadcrumbItem[];
    /**
     * A slim header: the breadcrumb and the actions as icons on one line,
     * without the title nor description (the glow stays).
     */
    compact?: boolean;
    description?: React.ReactNode;
    title?: React.ReactNode;
    /** Views of the page, switched from the header. */
    views?: IDashboardView[];
}

const DashboardContext =
    React.createContext<IDashboardContextValue>(defaultValue);
DashboardContext.displayName = '@busypeople/ui/dashboard';

export default DashboardContext;
