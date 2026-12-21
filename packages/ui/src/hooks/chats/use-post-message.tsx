import React from 'react';

import type { ISealedReaction } from '@busypeople/lib/chats/reactions';
import type { IPrivateFile } from '@busypeople/lib/e2ee/files';
import type { ChatsMessageOutput as Message } from '@busypeople/server/client/api';
import useAPI from '@busypeople/ui/hooks/api/use';
import useChats from '@busypeople/ui/hooks/chats/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';

/** What a message carries besides its text. */
export interface IOutgoing {
    /** An edit of the message (its new text), not a new one. */
    editing?: boolean;
    /** Ids of its files, in order, uploaded already. */
    files?: string[];
    /** In a private chat, its files as its ciphertext carries them. */
    privateFiles?: IPrivateFile[];
    /** In a private chat: only a reaction to another message. */
    reaction?: ISealedReaction;
    /** The message it quotes. */
    replyTo?: string;
    /** A voice message: its length and waveform (its audio in `files`). */
    voice?: { duration_ms: number; waveform?: number[] };
}

/** A message of a private chat, encrypted for it. */
export interface ISealed {
    ciphertext: string;
    epoch: number;
    generation: number;
}

/** How a message goes to its chat. */
export interface IPostOptions {
    /**
     * A private chat whose group restarted (a send refused for an older
     * generation): reads it again and brings its group up to date, before
     * the send is tried once more.
     */
    recover?: () => Promise<void>;
    /**
     * A private chat: encrypts a message (its text, files' keys and voice)
     * for it, sent as a ciphertext.
     */
    seal?: (id: string, body: string, extra: IOutgoing) => Promise<ISealed>;
    /** A reply in this thread (its first message's id). */
    thread?: string;
}

/** A send refused for an older generation of its chat's group (409). */
function isStaleGeneration(err: unknown): boolean {
    const response = (
        err as {
            response?: {
                data?: { fields?: Record<string, unknown> };
                status?: number;
            };
        } | null
    )?.response;
    return response?.status === 409 && !!response.data?.fields?.generation;
}

/**
 * Runs a sealed send, tried again once its chat's group is caught up
 * (`recover`) when refused for an older generation. Without `recover`,
 * as it is.
 *
 * @param send - The send.
 * @param recover - Brings the chat's group up to date.
 */
export async function retryingStale<T>(
    send: () => Promise<T>,
    recover?: () => Promise<void>,
): Promise<T> {
    try {
        return await send();
    } catch (err) {
        if (!recover || !isStaleGeneration(err)) throw err;
        await recover();
        return send();
    }
}

/**
 * Posts new messages, as the composer sends them: sealed in a private
 * chat (`seal`, its body empty), tried again once its group is caught up
 * when refused for an older generation (`recover`), in a thread with
 * `thread`. Sending reads the chat up to the message (in the chats list;
 * a thread's own read position is the server's). Resolves with the
 * message as the server has it, rejects on failure; no timeline is
 * changed (the caller's, if any, shows it).
 */
export default function usePostMessage(): (
    chatId: string,
    id: string,
    body: string,
    extra: IOutgoing,
    options: IPostOptions,
) => Promise<Message> {
    const { chats: api } = useAPI();
    const { workspace } = useWorkspace();
    const { markRead } = useChats();
    const workspaceId = workspace?.id;
    return React.useCallback(
        async (chatId, id, body, extra, { recover, seal, thread }) => {
            if (!workspaceId) throw new Error('no workspace');
            const res = await retryingStale(async () => {
                const sealed = seal ? await seal(id, body, extra) : null;
                return api.chatsIdMessagesPost(workspaceId, chatId, {
                    body: sealed ? '' : body,
                    ciphertext: sealed?.ciphertext,
                    epoch: sealed?.epoch,
                    files: extra.files?.length ? extra.files : undefined,
                    generation: sealed?.generation,
                    id,
                    reply_to: extra.replyTo,
                    thread_root: thread,
                    // Inside the ciphertext in a private chat.
                    voice: sealed ? undefined : extra.voice,
                });
            }, recover);
            if (!thread) markRead(chatId, res.data.seq);
            return res.data as Message;
        },
        [api, markRead, workspaceId],
    );
}
