/** What the palette is asked for, from the text typed in it. */
export interface IPaletteQuery {
    /**
     * `actions` (`>`), `task` (`#`, a task number), `people` (`@`), or
     * `all` without a prefix.
     */
    mode: 'actions' | 'all' | 'people' | 'task';
    /** The text after the prefix, trimmed. */
    text: string;
}

const PREFIXES: Record<string, IPaletteQuery['mode']> = {
    '#': 'task',
    '>': 'actions',
    '@': 'people',
};

/** Reads the prefix, if any, and the text after it. */
export function parsePaletteQuery(input: string): IPaletteQuery {
    const trimmed = input.trimStart();
    const mode = PREFIXES[trimmed.charAt(0)];
    return mode
        ? { mode, text: trimmed.slice(1).trim() }
        : { mode: 'all', text: trimmed.trim() };
}

/** Lower case, without accents: `Équipe` and `equipe` match. */
function fold(text: string): string {
    return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

/**
 * Whether `label` (or one of its `keywords`) holds every word of `text`,
 * whatever their case and accents. Empty text matches everything.
 */
export function matchesPalette(
    text: string,
    label: string,
    keywords: readonly string[] = [],
): boolean {
    const words = fold(text).split(/\s+/).filter(Boolean);
    if (words.length === 0) return true;
    const haystack = fold([label, ...keywords].join(' '));
    return words.every((word) => haystack.includes(word));
}

/** The task number typed (`#42`, `42`), or null. */
export function taskNumberOf(text: string): null | number {
    const match = /^#?(\d{1,9})$/.exec(text.trim());
    return match ? Number(match[1]) : null;
}

/** Tasks asked for in task mode (`#`): a short page. */
const TASK_PAGE = 10;
/** Tasks asked for among the other kinds found (no prefix). */
const TASK_FEW = 5;

/**
 * What the palette asks the task search for (`q` and its `Range`), or
 * `null` when it asks nothing: actions or people, no letter nor digit
 * typed, or (without a prefix) a single one that isn't a task number.
 */
export function taskSearchRequest(
    query: IPaletteQuery,
): null | { q: string; range: string } {
    if (query.mode !== 'all' && query.mode !== 'task') return null;
    const q = query.text.trim();
    if (!/[\p{L}\p{N}]/u.test(q)) return null;
    if (query.mode === 'all' && q.length < 2 && taskNumberOf(q) === null) {
        return null;
    }
    const count = query.mode === 'task' ? TASK_PAGE : TASK_FEW;
    return { q, range: `items=0-${count - 1}` };
}

/** Why a task isn't open, the strongest first. */
export type TaskState = 'archived' | 'closed' | 'completed';

/** Why a task isn't open (archived, closed, completed), or `null`. */
export function taskState(task: {
    archived_at?: null | string;
    closed?: boolean;
    completed_at?: null | string;
}): null | TaskState {
    if (task.archived_at) return 'archived';
    if (task.closed) return 'closed';
    if (task.completed_at) return 'completed';
    return null;
}
