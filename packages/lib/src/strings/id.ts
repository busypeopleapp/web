import { version as uuidVersion, v7 } from 'uuid';

// ID is a RFC9562 UUID v7 (time-ordered).
export interface ID {
    // String value.
    str: string;
}

// Converts a string to a UUID v7.
export function fromString(str: string): ID {
    try {
        if (!str) {
            throw new Error('empty string');
        }

        const version = uuidVersion(str);
        if (version != 7) {
            throw new Error('not version 7');
        }
    } catch (cause) {
        throw new Error(`invalid uuid`, { cause });
    }

    return { str };
}

// Returns a random ID.
export function random(): ID {
    return { str: v7() };
}
