import { isUUID } from '@busypeople/app/pages/workspace/projects/project-context';

/**
 * A task as named in a URL: its number (`/tasks/12345`), or its id in links
 * made before task numbers.
 */
export type TaskRef =
    { id: string; kind: 'id' } | { kind: 'number'; number: number };

/** Reads a task URL segment; null when it is neither a number nor an id. */
export function parseTaskRef(value: string | undefined): TaskRef | null {
    if (!value) return null;
    if (/^[1-9]\d{0,15}$/.test(value)) {
        return { kind: 'number', number: Number(value) };
    }
    if (isUUID(value)) {
        return { id: value, kind: 'id' };
    }
    return null;
}
