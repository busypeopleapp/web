/** Where the chat last opened in a workspace is kept, on this browser. */
const key = (workspace: string) => `busypeople-chats-last:${workspace}`;

/** The chat last opened in a workspace, on this browser. */
export function loadLastChat(workspace: string): null | string {
    try {
        return localStorage.getItem(key(workspace));
    } catch {
        return null;
    }
}

/** Keeps the chat opened, for the Chats menu to open it again. */
export function saveLastChat(workspace: string, chat: string) {
    try {
        localStorage.setItem(key(workspace), chat);
    } catch {
        // Not kept.
    }
}
