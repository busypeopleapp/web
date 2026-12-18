/** The workspace's name and description: edited on the settings page. */
export type WorkspaceIdentityField = 'description' | 'name';

/** Their keys in the settings list (`?key=`), apart from the settings'. */
export const IDENTITY_KEYS: Record<WorkspaceIdentityField, string> = {
    description: '@description',
    name: '@name',
};
