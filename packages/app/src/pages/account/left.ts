/** The query parameter saying which workspace the user was sent from. */
export const LEFT_PARAM = 'left';

/** Why the user was sent here from a workspace. */
export type LeftReason = 'erased' | 'gone';

/**
 * The path of the account page (or its sign-in), on the instance's pages
 * (see `instanceURL` of the platform), for a user who can no longer use the workspace they were in.
 *
 * @param reason - Their data was erased from it, or it is no longer
 * available to them (deleted, or they were removed: not said which).
 */
export function leftWorkspacePath(reason: LeftReason): string {
    return `/?${LEFT_PARAM}=${reason}`;
}
