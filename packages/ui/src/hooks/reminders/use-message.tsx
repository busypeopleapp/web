import type {
    ChatsApi,
    ChatsMessageOutput as Message,
} from '@busypeople/server/client/api';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQuery from '@busypeople/ui/hooks/api/use-query';
import usePrivateChats from '@busypeople/ui/hooks/private-chats/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';

/** Replies read at once in a thread, and pages at most. */
const THREAD_PAGE_SIZE = 200;
const THREAD_PAGES = 5;

/** The message a reminder is about, as the reader may see it. */
export type ReminderMessage =
    /** Deleted, or not readable here (its chat left, no key for it…). */
    | { state: 'gone' }
    /** Being read, or decrypted. */
    | { state: 'loading' }
    | {
          author: null | string;
          /** Its text, in light Markdown; empty for a file, a voice message… */
          body: string;
          state: 'ready';
          /** For a thread's reply, the message its thread is under. */
          threadRoot: null | string;
      };

/**
 * Reads one message, as the chat does: the timeline around it, which gives
 * the root of its thread instead when it is a reply, then this thread.
 */
async function readMessage(
    api: ChatsApi,
    workspace: string,
    chat: string,
    id: string,
): Promise<Message | null> {
    const around = await api.chatsIdMessagesGet(
        workspace,
        chat,
        undefined,
        undefined,
        id,
        1,
    );
    const found = around.data.list.at(0);
    if (!found || found.id === id) return found ?? null;
    let after = 0;
    for (let page = 0; page < THREAD_PAGES; page++) {
        const { replies } = (
            await api.chatsIdMessagesMessageIdThreadGet(
                workspace,
                chat,
                found.id,
                after,
                THREAD_PAGE_SIZE,
            )
        ).data;
        const reply = replies.find((m) => m.id === id);
        if (reply) return reply;
        if (replies.length < THREAD_PAGE_SIZE) return null;
        after = replies[replies.length - 1].seq;
    }
    return null;
}

/**
 * The message a reminder is about, read from its chat. A private chat's is
 * decrypted here, with the keys this browser has: nothing of its text goes
 * anywhere.
 */
export default function useReminderMessage(
    chat: null | string,
    id: null | string,
): ReminderMessage {
    const { chats: api } = useAPI();
    const { workspace } = useWorkspace();
    // Changes with the keys: decrypted again as they come.
    const { open } = usePrivateChats();
    const workspaceId = workspace?.id;
    const { data, error, loading } = useAPIQuery(
        async () => ({
            data:
                workspaceId && chat && id
                    ? await readMessage(api, workspaceId, chat, id)
                    : null,
        }),
        [api, chat, id, workspaceId],
        '@busypeople/ui/hooks/reminders:message',
    );
    if (!chat || !id || error) return { state: 'gone' };
    if (loading) return { state: 'loading' };
    if (!data || data.deleted_at) return { state: 'gone' };
    const message = {
        author: data.author ?? null,
        state: 'ready' as const,
        threadRoot: data.thread_root ?? null,
    };
    if (!data.ciphertext) return { ...message, body: data.body ?? '' };
    const read = open(chat, {
        ciphertext: data.ciphertext,
        epoch: data.epoch,
        generation: data.generation,
        id: data.id,
        user: data.author,
    });
    if ('content' in read) return { ...message, body: read.content.body };
    return { state: read.failure === 'loading' ? 'loading' : 'gone' };
}
