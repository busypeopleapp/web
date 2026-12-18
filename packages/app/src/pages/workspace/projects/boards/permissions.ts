import type { ProjectsBoardOutput } from '@busypeople/server/client/api';

export type Board = ProjectsBoardOutput;

/**
 * Whether the user can change a board's name, columns and filters, or delete
 * it: its owner, or an admin once the board has no owner any more.
 *
 * @param isAdmin - The user is a project or workspace admin.
 */
export function canEditBoard(
    board: Pick<Board, 'owner'>,
    userId: string | undefined,
    isAdmin: boolean,
): boolean {
    if (board.owner) {
        return board.owner === userId;
    }
    return isAdmin;
}

/**
 * Whether the user can share or unshare a board: admins only, on any board
 * of the project.
 */
export function canShareBoard(isAdmin: boolean): boolean {
    return isAdmin;
}
