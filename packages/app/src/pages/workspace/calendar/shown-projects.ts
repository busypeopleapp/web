import * as React from 'react';

/** Where the projects shown in the calendar are kept, on this browser. */
const KEY = 'busypeople-calendar-projects';
/** The calendar's view, kept on this browser. */
const VIEW_KEY = 'busypeople-calendar-view';

const listeners = new Set<() => void>();

function read(): string[] {
    try {
        const value = JSON.parse(localStorage.getItem(KEY) ?? '[]') as unknown;
        return Array.isArray(value)
            ? value.filter((v): v is string => typeof v === 'string')
            : [];
    } catch {
        return [];
    }
}

/**
 * The projects whose calendars (milestones, task due dates, sprints) the
 * calendar shows, none at first; toggled from its menu, kept on this
 * browser.
 */
export function useShownProjects(): [string[], (project: string) => void] {
    const [shown, setShown] = React.useState(read);
    React.useEffect(() => {
        const update = () => setShown(read());
        listeners.add(update);
        return () => {
            listeners.delete(update);
        };
    }, []);
    const toggle = React.useCallback((project: string) => {
        const now = read();
        const next = now.includes(project)
            ? now.filter((p) => p !== project)
            : [...now, project];
        try {
            localStorage.setItem(KEY, JSON.stringify(next));
        } catch {
            // Kept for this page only.
        }
        for (const listener of listeners) listener();
        setShown(next);
    }, []);
    return [shown, toggle];
}

/** The calendar's last view on this browser (a week at first). */
export function loadView(): 'day' | 'month' | 'week' {
    try {
        const v = localStorage.getItem(VIEW_KEY);
        return v === 'day' || v === 'month' ? v : 'week';
    } catch {
        return 'week';
    }
}

/** Keeps the calendar's view on this browser. */
export function saveView(view: 'day' | 'month' | 'week') {
    try {
        localStorage.setItem(VIEW_KEY, view);
    } catch {
        // Not kept.
    }
}

/** The calendar last opened in a workspace, on this browser. */
export function loadLastCalendar(workspace: string): null | string {
    try {
        return localStorage.getItem(`busypeople-calendar-last:${workspace}`);
    } catch {
        return null;
    }
}

/** How many opened calendars are remembered, most recent first. */
const RECENT_KEPT = 50;

/**
 * Keeps the calendar opened, for `/calendar` to open it again, first among
 * those opened lately.
 */
export function saveLastCalendar(workspace: string, calendar: string) {
    try {
        localStorage.setItem(`busypeople-calendar-last:${workspace}`, calendar);
        const recent = [
            calendar,
            ...loadRecentCalendars(workspace).filter((id) => id !== calendar),
        ].slice(0, RECENT_KEPT);
        localStorage.setItem(
            `busypeople-calendar-recent:${workspace}`,
            JSON.stringify(recent),
        );
    } catch {
        // Kept for this page only.
    }
}

/** The calendars opened lately on this browser, most recent first. */
export function loadRecentCalendars(workspace: string): string[] {
    try {
        const value = JSON.parse(
            localStorage.getItem(`busypeople-calendar-recent:${workspace}`) ??
                '[]',
        ) as unknown;
        return Array.isArray(value)
            ? value.filter((id): id is string => typeof id === 'string')
            : [];
    } catch {
        return [];
    }
}

/** Whether declined invitations show, on this browser (they do at first). */
export function loadShowDeclined(): boolean {
    try {
        return (
            localStorage.getItem('busypeople-calendar-declined') !== 'hidden'
        );
    } catch {
        return true;
    }
}

/** Keeps whether declined invitations show. */
export function saveShowDeclined(show: boolean) {
    try {
        localStorage.setItem(
            'busypeople-calendar-declined',
            show ? 'shown' : 'hidden',
        );
    } catch {
        // Kept for this page only.
    }
}

/**
 * The zoom of the day and week views on this browser (one hour's height),
 * or null to fit the working hours.
 */
export function loadZoom(): null | number {
    try {
        const value = Number(localStorage.getItem('busypeople-calendar-zoom'));
        return value > 0 ? value : null;
    } catch {
        return null;
    }
}

/** Keeps the zoom chosen, or null to fit the working hours again. */
export function saveZoom(zoom: null | number) {
    try {
        if (zoom === null) localStorage.removeItem('busypeople-calendar-zoom');
        else localStorage.setItem('busypeople-calendar-zoom', String(zoom));
    } catch {
        // Kept for this page only.
    }
}
