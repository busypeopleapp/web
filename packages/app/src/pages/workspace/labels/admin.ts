import type {
    toCategoryPatchInput,
    toCategoryPostInput,
    toValuePatchInput,
    toValuePostInput,
} from '@busypeople/app/pages/workspace/labels/schema';

/**
 * How label settings save, whatever their scope (a project's task labels,
 * the workspace's page labels): each call rejects with the server's error.
 */
export interface ILabelsAdmin {
    createCategory: (
        input: ReturnType<typeof toCategoryPostInput>,
    ) => Promise<unknown>;
    createValue: (
        categoryId: string,
        input: ReturnType<typeof toValuePostInput>,
    ) => Promise<unknown>;
    deleteCategory: (categoryId: string) => Promise<unknown>;
    deleteValue: (categoryId: string, valueId: string) => Promise<unknown>;
    updateCategory: (
        categoryId: string,
        patch: ReturnType<typeof toCategoryPatchInput>,
    ) => Promise<unknown>;
    updateValue: (
        categoryId: string,
        valueId: string,
        patch: ReturnType<typeof toValuePatchInput>,
    ) => Promise<unknown>;
}
