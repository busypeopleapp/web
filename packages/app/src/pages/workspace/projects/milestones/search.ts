import type { Milestone } from '@busypeople/app/pages/workspace/projects/milestones/context';

/** Lowercase, without accents, for matching typed text. */
function fold(value: string): string {
    return value
        .normalize('NFD')
        .replace(/\p{Diacritic}/gu, '')
        .toLowerCase();
}

interface ISearchOptions {
    /** Ids always listed, whatever the search (the picked milestones). */
    keep?: string[];
    /** Also list completed milestones. */
    showCompleted?: boolean;
}

/**
 * The milestones to list for a search: those whose name contains every
 * typed word (ignoring case and accents), open ones first, completed ones
 * only with `showCompleted`. Milestones in `keep` are always listed, first,
 * so a picked milestone never disappears from the list.
 */
export function searchMilestones(
    milestones: Milestone[],
    query: string,
    { keep = [], showCompleted = false }: ISearchOptions = {},
): Milestone[] {
    const words = fold(query).split(/\s+/).filter(Boolean);
    const kept = new Set(keep);
    const matches = (m: Milestone) => {
        const name = fold(m.name);
        return words.every((w) => name.includes(w));
    };
    const listed = milestones.filter(
        (m) =>
            !kept.has(m.id) && (showCompleted || !m.completed_at) && matches(m),
    );
    const open = listed.filter((m) => !m.completed_at);
    const completed = listed.filter((m) => m.completed_at);
    return [...milestones.filter((m) => kept.has(m.id)), ...open, ...completed];
}
