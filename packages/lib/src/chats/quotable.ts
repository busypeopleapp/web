/**
 * Whether a chat message may be quoted in a document. Never one of a
 * private chat (end-to-end encrypted): a document is read by others, and
 * its text must not leave the chat. An encrypted message, or one whose
 * chat isn't known, isn't quoted either.
 */

/** What's known of a chat: its visibility, and whether it's encrypted. */
interface IQuotedChat {
    mls_epoch?: null | number;
    visibility?: string;
}

/** Whether a chat's messages may be quoted: not a private one. */
export function canQuoteChat(chat: IQuotedChat | null | undefined): boolean {
    if (!chat?.visibility) return false;
    if (chat.visibility === 'private') return false;
    return chat.mls_epoch === null || chat.mls_epoch === undefined;
}

/**
 * What's known of a message: its kind, whether encrypted, its chat. The
 * server answers a private chat's with `private` and nothing else.
 */
interface IQuotedMessage {
    chat?: IQuotedChat | null;
    encrypted?: boolean;
    kind?: string;
    private?: boolean;
}

/** Whether a message may be quoted: not encrypted, in a chat that may. */
export function canQuoteMessage(
    message: IQuotedMessage,
    chat: IQuotedChat | null | undefined = message.chat,
): boolean {
    if (message.private) return false;
    if (message.encrypted || message.kind === 'encrypted') return false;
    return canQuoteChat(chat);
}
