import React from 'react';

import type {
    IPrivateContent,
    OpenFailure,
} from '@busypeople/lib/e2ee/envelope';
import type { ChatsChatOutput as Chat } from '@busypeople/server/client/api';
import defaultValue from '@busypeople/ui/hooks/private-chats/default';

/**
 * Where this browser stands in a private chat:
 * - `loading`: reading what it keeps;
 * - `ready`: it reads and writes;
 * - `waiting`: not in the chat's group yet (a pending member, or a device
 *   another member's browser hasn't added yet);
 * - `unavailable`: encryption isn't set up on this browser.
 */
export type PrivateChatState = 'loading' | 'ready' | 'unavailable' | 'waiting';

/** A message as the server has it, to decrypt. */
export interface ISealedMessage {
    ciphertext?: string;
    epoch?: number | null;
    /** The generation of its group (none: the first). */
    generation?: number | null;
    id: string;
    user?: null | string;
}

export type OpenResult =
    { content: IPrivateContent } | { failure: 'loading' | OpenFailure };

export interface IPrivateChatsValue {
    /** Where this browser stands in a private chat. */
    chatState: (chatId: string) => PrivateChatState;
    /** Decrypts a message of a private chat with the keys at hand. */
    open: (chatId: string, message: ISealedMessage) => OpenResult;
    /**
     * Reads a private chat again and brings its group up to date: after a
     * send refused for an older generation (its group restarted).
     */
    recover: (chatId: string) => Promise<void>;
    /** Encrypts a message for a private chat, at its current epoch. */
    seal: (
        chatId: string,
        messageId: string,
        content: IPrivateContent,
    ) => Promise<{ ciphertext: string; epoch: number; generation: number }>;
    /** Changes whenever keys or states change: read `open` again. */
    version: number;
    /** Keeps a chat's group up to date while it is shown. */
    watch: (chat: Chat) => () => void;
}

const PrivateChatsContext =
    React.createContext<IPrivateChatsValue>(defaultValue);
PrivateChatsContext.displayName = '@busypeople/ui/private-chats';

export default PrivateChatsContext;
