/**
 * Interface for a store.
 */
export interface IStorer {
    /**
     * Clears all keys from storage.
     */
    clear: () => void;
    /**
     * Deletes a key from storage.
     * @param key - The key to delete.
     */
    delete: (key: string) => void;
    /**
     * Checks if a key exists in storage.
     * @param key - The key to check.
     * @returns True if the key exists, false otherwise.
     */
    exists: (key: string) => boolean;
    /**
     * Retrieves a value from storage.
     * @param key - The key to retrieve.
     * @returns The value associated with the key, or undefined if not found.
     */
    get: (key: string) => string | undefined;
    /**
     * Sets a value in storage.
     * @param key - The key to set.
     * @param value - The value to associate with the key.
     */
    set: (key: string, value: string) => void;
}
