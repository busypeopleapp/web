import React from 'react';

import useAuth from '@busypeople/ui/hooks/auth/use';
import useRealtime from '@busypeople/ui/hooks/realtime/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';

/** Someone stops showing as typing this long after their last frame. */
const TYPING_TIMEOUT_MS = 6_000;

/** Result of {@link useTyping}. */
interface IUseTyping {
    /** Says the user is typing (throttled by the realtime client). */
    typing: () => void;
    /** Who else is typing in the chat's main timeline, first come first. */
    typists: string[];
}

/**
 * Who is typing in a chat's main timeline (or in one of its threads, by
 * its first message), from the socket's `typing` frames, and a way to say
 * the user is. Empty while realtime is off.
 */
export default function useTyping(chatId: string, thread?: string): IUseTyping {
    const { sendTyping, subscribe } = useRealtime();
    const { workspace } = useWorkspace();
    const { user } = useAuth();
    const [typists, setTypists] = React.useState<string[]>([]);
    const workspaceId = workspace?.id;
    const me = user?.id;

    React.useEffect(() => {
        setTypists([]);
        const timers = new Map<string, ReturnType<typeof setTimeout>>();
        const stop = (who: string) => {
            timers.delete(who);
            setTypists((list) => list.filter((u) => u !== who));
        };
        const unsubscribe = subscribe((frame) => {
            if (
                frame.type !== 'typing' ||
                frame.workspace !== workspaceId ||
                frame.chat !== chatId
            ) {
                return;
            }
            const data = (frame.data ?? {}) as {
                thread?: null | string;
                user?: string;
            };
            const who = data.user;
            // `null` and absent both mean the main timeline.
            if (!who || who === me || (data.thread ?? undefined) !== thread) {
                return;
            }
            clearTimeout(timers.get(who));
            timers.set(
                who,
                setTimeout(() => stop(who), TYPING_TIMEOUT_MS),
            );
            setTypists((list) => (list.includes(who) ? list : [...list, who]));
        });
        return () => {
            unsubscribe();
            for (const timer of timers.values()) clearTimeout(timer);
        };
    }, [chatId, me, subscribe, thread, workspaceId]);

    // A message posted: its author isn't typing anymore.
    React.useEffect(
        () =>
            subscribe((frame) => {
                if (
                    frame.type !== 'chat.event' ||
                    frame.workspace !== workspaceId ||
                    frame.chat !== chatId
                ) {
                    return;
                }
                const event = frame.data as {
                    data?: { author?: string; thread_root?: null | string };
                    type?: string;
                };
                const author = event.data?.author;
                if (
                    event.type === 'message.created' &&
                    author &&
                    (event.data?.thread_root ?? undefined) === thread
                ) {
                    setTypists((list) =>
                        list.includes(author)
                            ? list.filter((u) => u !== author)
                            : list,
                    );
                }
            }),
        [chatId, subscribe, thread, workspaceId],
    );

    const typing = React.useCallback(
        () => sendTyping(chatId, thread),
        [chatId, sendTyping, thread],
    );

    return { typing, typists };
}
