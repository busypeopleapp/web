/**
 * What a workspace's members may do:
 * - `active`: everything;
 * - `read_only`: read and export, keep their own reading state; change
 *   nothing;
 * - `locked`: nothing but see that the workspace is locked.
 */
export type WorkspaceState = 'active' | 'locked' | 'read_only';

const STATES = new Set<string>(['active', 'locked', 'read_only']);

/**
 * A workspace's state as the server sent it; `active` when missing or
 * unknown (an older server).
 *
 * @param value - The `state` field of a workspace, or of a frame.
 */
export function parseWorkspaceState(value: unknown): WorkspaceState {
    return typeof value === 'string' && STATES.has(value)
        ? (value as WorkspaceState)
        : 'active';
}
