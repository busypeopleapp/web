/** A reaction sent inside a private chat's encrypted message. */
export interface ISealedReaction {
    emoji: string;
    /** The message it reacts to. */
    message: string;
    /** Added, or taken back. */
    on: boolean;
}

interface IReactable {
    id: string;
    reactions?: { emoji: string; users: string[] }[];
}

/**
 * A private chat's messages as shown: the messages that only carry a
 * reaction (`reactionOf`, with who sent it) are folded into the reactions
 * of the message they react to, in order, from what that message already
 * shows (a reaction just made here); they don't show themselves.
 */
export function foldReactions<M extends IReactable>(
    messages: M[],
    reactionOf: (message: M) => (ISealedReaction & { user: string }) | null,
): M[] {
    const changes = new Map<string, (ISealedReaction & { user: string })[]>();
    const kept: M[] = [];
    for (const message of messages) {
        const reaction = reactionOf(message);
        if (!reaction) {
            kept.push(message);
            continue;
        }
        const list = changes.get(reaction.message) ?? [];
        list.push(reaction);
        changes.set(reaction.message, list);
    }
    if (!changes.size) return kept;
    return kept.map((message) => {
        const list = changes.get(message.id);
        if (!list) return message;
        const byEmoji = new Map<string, Set<string>>(
            (message.reactions ?? []).map((r) => [r.emoji, new Set(r.users)]),
        );
        for (const { emoji, on, user } of list) {
            const users = byEmoji.get(emoji) ?? new Set<string>();
            if (on) users.add(user);
            else users.delete(user);
            byEmoji.set(emoji, users);
        }
        return {
            ...message,
            reactions: [...byEmoji]
                .filter(([, users]) => users.size > 0)
                .map(([emoji, users]) => ({ emoji, users: [...users] })),
        };
    });
}
