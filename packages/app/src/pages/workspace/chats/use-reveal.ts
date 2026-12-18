import * as React from 'react';

import type { ISealedReaction } from '@busypeople/lib/chats/reactions';
import type { IPrivateFile } from '@busypeople/lib/e2ee/files';
import type { ChatsChatOutput as Chat } from '@busypeople/server/client/api';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import usePrivateChats from '@busypeople/ui/hooks/private-chats/use';

/** A file of a message, as the server lists it. */
interface IShownFile {
    height?: null | number;
    id: string;
    mime_type: string;
    name: string;
    size: number;
    width?: null | number;
}

/** The fields of a message decryption needs and fills. */
interface IShownMessage {
    author?: null | string;
    body?: string;
    ciphertext?: string;
    epoch?: null | number;
    files?: IShownFile[];
    generation?: null | number;
    id: string;
    kind?: string;
    payload?: Record<string, unknown>;
    /** Only a reaction to another message, and who sent it. */
    privateReaction?: IRevealed['privateReaction'];
}

/** What decryption adds to a message, besides its content. */
export interface IRevealed {
    /** Only a reaction to another message, and who sent it. */
    privateReaction?: ISealedReaction & { user: string };
}

/**
 * A private message's files as it describes them: their real name, type,
 * size and dimensions, and their key; a file it doesn't describe stays
 * as listed (it can't be opened).
 */
function revealFiles(
    files: IShownFile[] | undefined,
    described: IPrivateFile[] | undefined,
): (IShownFile & { key?: string })[] | undefined {
    return files?.map((file) => {
        const own = described?.find((d) => d.id === file.id);
        if (!own) return file;
        return {
            ...file,
            height: own.height ?? null,
            key: own.key,
            mime_type: own.mimeType,
            name: own.name,
            size: own.size,
            width: own.width ?? null,
        };
    });
}

/**
 * Shows a private chat's messages: their text decrypted, or why it can't
 * be read here. Messages of other chats are returned as they are. Changes
 * whenever this device learns keys.
 */
export function useReveal(
    chat: Pick<Chat, 'id' | 'visibility'>,
): <M extends IShownMessage>(message: M) => M {
    const { __ } = useI18N();
    const { open, version } = usePrivateChats();
    const isPrivate = chat.visibility === 'private';
    return React.useCallback(
        <M extends IShownMessage>(message: M): M => {
            if (!isPrivate || !message.ciphertext) return message;
            const read = open(chat.id, {
                ciphertext: message.ciphertext,
                epoch: message.epoch,
                generation: message.generation,
                id: message.id,
                user: message.author,
            });
            // Shown as text: decrypted, or why it can't be.
            if ('content' in read) {
                const { body, files, reaction, voice } = read.content;
                if (reaction && message.author) {
                    return {
                        ...message,
                        privateReaction: { ...reaction, user: message.author },
                    };
                }
                return {
                    ...message,
                    body,
                    files: revealFiles(message.files, files),
                    kind: 'text',
                    ...(voice
                        ? { payload: { ...message.payload, voice } }
                        : {}),
                };
            }
            return {
                ...message,
                body:
                    read.failure === 'loading'
                        ? '…'
                        : read.failure === 'missing-key'
                          ? __(
                                '_Sent before this device joined: it can not be read here._',
                            )
                          : __('_This message can not be read._'),
                kind: 'text',
            };
        },
        // `version`: keys learned since.
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [__, chat.id, isPrivate, open, version],
    );
}
