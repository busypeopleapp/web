/**
 * Notification kinds the client knows how to show (`<domain>.<what>`);
 * others are left out until it does.
 */
export const KNOWN_NOTIFICATION_KINDS = [
    'document.approval',
    'document.comment',
    'document.updated',
    'document.mention',
    'document.review_due',
    'document.reminder',
    'chat.reminder',
    'reminder',
    'task.assigned',
    'task.comment',
    'calendar.invitation',
    'calendar.answer',
    'calendar.guest_waiting',
    'call.bot_not_joined',
    'member.picture_set',
    'member.picture_removed',
    'emoji.deleted',
    'workspace.export_ready',
    'workspace.export_failed',
    'integration.update_pending',
    'integration.manifest_warning',
    'integration.terms_changed',
    'integration.webhooks_paused',
] as const;
export type NotificationKind = (typeof KNOWN_NOTIFICATION_KINDS)[number];

/** Whether the client knows how to show this kind of notification. */
export function isKnownNotification(kind: string): kind is NotificationKind {
    return (KNOWN_NOTIFICATION_KINDS as readonly string[]).includes(kind);
}

/**
 * The address of who did it, for someone invited by email, from outside
 * the workspace (`external`); null for a member.
 */
export function notificationExternal(
    data: Record<string, unknown> | undefined,
): null | string {
    const external = data?.external as { email?: unknown } | null | undefined;
    return typeof external?.email === 'string' && external.email
        ? external.email
        : null;
}

/**
 * The name of who did it, for a guest of a page (`guest`); null for a
 * member.
 */
export function notificationGuest(
    data: Record<string, unknown> | undefined,
): null | string {
    const guest = data?.guest as { name?: unknown } | null | undefined;
    return typeof guest?.name === 'string' && guest.name ? guest.name : null;
}

/**
 * A text of a notification's data written in several languages
 * (`{"en_US": "…", "fr_FR": "…"}`): in `locale`, else in `en_US`, with the
 * one it's in; null without either, or for anything else.
 */
export function notificationText(
    data: Record<string, unknown> | undefined,
    key: string,
    locale: string,
): null | { locale: string; text: string } {
    const texts = data?.[key];
    if (typeof texts !== 'object' || texts === null) return null;
    for (const code of [locale, 'en_US']) {
        const text = (texts as Record<string, unknown>)[code];
        if (typeof text === 'string' && text.trim()) {
            return { locale: code, text: text.trim() };
        }
    }
    return null;
}

/** The id a notification's data names under `key`, if any. */
export function notificationTarget(
    data: Record<string, unknown> | undefined,
    key: string,
): null | string {
    const value = data?.[key];
    return typeof value === 'string' && value !== '' ? value : null;
}

/** The ids a notification's data lists under `key`; none without a list. */
export function notificationTargets(
    data: Record<string, unknown> | undefined,
    key: string,
): string[] {
    const value = data?.[key];
    return Array.isArray(value)
        ? value.filter((id): id is string => typeof id === 'string' && !!id)
        : [];
}
