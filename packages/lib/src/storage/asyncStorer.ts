/**
 * Interface for an asynchronous store (IndexedDB): values are kept as they
 * are (structured clone), not as strings.
 */
export interface IAsyncStorer {
    /**
     * Clears all keys from storage.
     */
    clear: () => Promise<void>;
    /**
     * Deletes a key from storage.
     * @param key - The key to delete.
     */
    delete: (key: string) => Promise<void>;
    /**
     * Retrieves a value from storage.
     * @param key - The key to retrieve.
     * @returns The value associated with the key, or undefined if not found.
     */
    get: (key: string) => Promise<unknown>;
    /**
     * Sets a value in storage.
     * @param key - The key to set.
     * @param value - The value to associate with the key.
     */
    set: (key: string, value: unknown) => Promise<void>;
}
