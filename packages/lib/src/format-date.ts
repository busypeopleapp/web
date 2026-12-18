/**
 * A date as "Month day, year" in English.
 *
 * @public Not used yet; kept for upcoming pages.
 */
export function formatDate(date: Date): string {
    return date.toLocaleDateString('en-US', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
    });
}
