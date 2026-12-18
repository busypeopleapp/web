import type * as React from 'react';

import type { DateTime } from 'luxon';

/** An action on an item, in its menu (right click, or "⋯"). */
export interface ICalendarItemAction {
    destructive?: boolean;
    label: string;
    /** Done, with the item's element (to open something next to it). */
    onSelect: (anchor: HTMLElement) => void;
}

/**
 * Something shown in a calendar view: an event, a busy slot (someone
 * else's private time), or a project's milestone, task or sprint.
 */
export interface ICalendarItem {
    /** Its menu (See, Edit, Delete…); none: no menu. */
    actions?: ICalendarItemAction[];
    all_day: boolean;
    /**
     * An invitation: the user's answer. Waiting for one: lightly tinted and
     * outlined; maybe:
     * striped; declined: faded and struck through.
     */
    answer?: 'accepted' | 'declined' | 'needs_action' | 'tentative';
    /** #rrggbb; none: the theme's. */
    color?: string;
    /** A project item done (struck through). */
    done?: boolean;
    /** Excluded. RFC 3339. */
    end: string;
    /** Who comes: those who accepted, and those who answered maybe. */
    guests?: { maybe: number; yes: number };
    /** Opened from a link: pulses for a moment, scrolled into view. */
    highlighted?: boolean;
    key: string;
    kind: 'busy' | 'event' | 'project';
    /** Its link (a video call…), shown by its address's host. */
    link?: string;
    location?: string;
    /**
     * Opens it, next to `anchor` (the item clicked); absent: not clickable
     * (a busy slot).
     */
    onOpen?: (anchor: HTMLElement) => void;
    /**
     * Moves it, or its start or end (dragged in the day and week views;
     * all-day ones by whole days, at midnight UTC); absent: it can't be.
     */
    onReschedule?: (start: DateTime, end: DateTime) => void;
    start: string;
    status?: 'cancelled' | 'confirmed' | 'tentative';
    title: string;
}

/** An item's colours: a tinted fill and a solid edge, or busy stripes. */
export function itemStyle(item: ICalendarItem): React.CSSProperties {
    if (item.kind === 'busy') {
        return {
            backgroundImage:
                'repeating-linear-gradient(135deg, color-mix(in oklab, currentColor 12%, transparent) 0 6px, transparent 6px 12px)',
        };
    }
    const color = item.color || 'oklch(var(--primary))';
    // Waiting for an answer: a light tint (its span shows) and a dashed
    // outline.
    if (item.answer === 'needs_action') {
        return {
            backgroundColor: `color-mix(in oklab, ${color} 10%, oklch(var(--background)))`,
            borderLeftColor: color,
            outline: `1px dashed ${color}`,
            outlineOffset: -1,
        };
    }
    if (item.answer === 'tentative') {
        return {
            // Per theme (light: paler, so the title reads over them).
            backgroundColor: `color-mix(in oklab, ${color} var(--calendar-maybe-tint), oklch(var(--background)))`,
            backgroundImage: `repeating-linear-gradient(135deg, color-mix(in oklab, ${color} var(--calendar-maybe-stripe), transparent) 0 var(--calendar-maybe-stripe-width), transparent var(--calendar-maybe-stripe-width) 12px)`,
            borderLeftColor: color,
        };
    }
    return {
        backgroundColor: `color-mix(in oklab, ${color} 18%, oklch(var(--background)))`,
        borderLeftColor: color,
    };
}
