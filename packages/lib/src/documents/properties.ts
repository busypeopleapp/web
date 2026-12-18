/**
 * A page's properties: its status and when its content must be
 * checked again (the review date, a UTC day).
 */

/** A page's statuses, in their order. */
export const DOCUMENT_STATUSES = [
    'draft',
    'in_progress',
    'in_review',
    'published',
    'archived',
] as const;
export type DocumentStatus = (typeof DOCUMENT_STATUSES)[number];

/** Whether a value is a page's status. */
export function isDocumentStatus(value: unknown): value is DocumentStatus {
    return (DOCUMENT_STATUSES as readonly unknown[]).includes(value);
}

/** Today's UTC day, `YYYY-MM-DD`: the day review dates are compared to. */
export function todayUTC(now: Date = new Date()): string {
    return now.toISOString().slice(0, 10);
}

/**
 * Where a page's review stands: none set, verified until its date, or due
 * since the date has come (its reviewers were notified).
 */
export function reviewState(
    reviewDate: null | string | undefined,
    today: string,
): 'due' | 'none' | 'verified' {
    if (!reviewDate) return 'none';
    return reviewDate <= today ? 'due' : 'verified';
}
