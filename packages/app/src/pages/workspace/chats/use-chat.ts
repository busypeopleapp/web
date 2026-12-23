import React from 'react';

import { describeError } from '@busypeople/lib/error/describe';
import type {
    ChatsChatOutput as Chat,
    ChatsChatOutputMembership as Membership,
} from '@busypeople/server/client/api';
import useAPI from '@busypeople/ui/hooks/api/use';
import useChats from '@busypeople/ui/hooks/chats/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useRealtime from '@busypeople/ui/hooks/realtime/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';

/** Result of {@link useChat}. */
interface IUseChat {
    /** The chat; `undefined` while loading or when not found. */
    chat?: Chat;
    /**
     * Refused (`403`): a private chat while the workspace has private
     * chats turned off.
     */
    forbidden: boolean;
    loading: boolean;
    /** Not found, or not visible to the user (`404`). */
    notFound: boolean;
    /** Replaces the chat after a change (in the list too when listed). */
    update: (chat: Chat) => void;
}

/**
 * A chat by id: from the user's chat list (kept live), else read through
 * REST (a public channel or, for workspace admins, any chat they aren't a
 * member of). A chat the user is a member of goes back into the list, shown
 * again if they had hidden it: they opened it on purpose.
 */
export function useChat(id: string | undefined): IUseChat {
    const { chats, ready, upsert } = useChats();
    const { chats: api } = useAPI();
    const { workspace } = useWorkspace();
    const { getLogger } = useLogger();
    const listed = id ? chats.get(id) : undefined;
    const [fetched, setFetched] = React.useState<Chat | undefined>();
    const [notFound, setNotFound] = React.useState(false);
    const [forbidden, setForbidden] = React.useState(false);
    const [loading, setLoading] = React.useState(false);
    // Read again: the chat changed while shown out of the list.
    const [round, setRound] = React.useState(0);
    const { onConnected, subscribe } = useRealtime();
    // The chat just hidden from its own page: leaving the list makes it read
    // again before the page closes, and that read must not show it again.
    const hiddenHere = React.useRef<string | null>(null);

    const workspaceId = workspace?.id;

    // Read on opening the page: into the list, shown again first if hidden.
    const keep = React.useCallback(
        (chat: Chat) => {
            if (!chat.membership) {
                setFetched(chat);
                return;
            }
            if (!chat.membership.hidden || !workspaceId) {
                upsert(chat);
                return;
            }
            setFetched(chat);
            if (hiddenHere.current === chat.id) return;
            api.chatsIdPrefsPatch(workspaceId, chat.id, { hidden: false })
                .then((res) =>
                    upsert({ ...chat, membership: res.data as Membership }),
                )
                .catch((err: unknown) =>
                    getLogger(
                        '@busypeople/app/pages/workspace/chats:useChat',
                    ).debug('failed to show a hidden chat again', {
                        chat: chat.id,
                        ...describeError(err),
                    }),
                );
        },
        [api, getLogger, upsert, workspaceId],
    );

    // Another chat opened: hiding the previous one is done with.
    React.useEffect(() => {
        if (hiddenHere.current !== id) hiddenHere.current = null;
    }, [id]);

    const needsFetch = ready && !!id && !listed;
    React.useEffect(() => {
        setFetched(undefined);
        setNotFound(false);
        setForbidden(false);
        if (!needsFetch || !workspaceId) return;
        let cancelled = false;
        setLoading(true);
        api.chatsIdGet(workspaceId, id!)
            .then((res) => {
                if (!cancelled) keep(res.data as Chat);
            })
            .catch((err: unknown) => {
                if (cancelled) return;
                getLogger(
                    '@busypeople/app/pages/workspace/chats:useChat',
                ).debug('failed to read a chat', {
                    chat: id,
                    ...describeError(err),
                });
                if (
                    (err as { response?: { status?: number } } | null)?.response
                        ?.status === 403
                ) {
                    setForbidden(true);
                } else {
                    setNotFound(true);
                }
            })
            .finally(() => {
                if (!cancelled) setLoading(false);
            });
        return () => {
            cancelled = true;
        };
    }, [
        api,
        getLogger,
        id,
        keep,
        needsFetch,
        /* effect dep */ round,
        workspaceId,
    ]);

    // Out of the list, back after a cut: its changes never come again. Read
    // again in place, the page staying as it is meanwhile.
    React.useEffect(() => {
        if (!needsFetch || !workspaceId || !id) return;
        let cancelled = false;
        const stop = onConnected(({ reconnected }) => {
            if (!reconnected) return;
            api.chatsIdGet(workspaceId, id)
                .then((res) => {
                    if (!cancelled) keep(res.data as Chat);
                })
                .catch((err: unknown) => {
                    if (cancelled) return;
                    getLogger(
                        '@busypeople/app/pages/workspace/chats:useChat',
                    ).debug('failed to read a chat again', {
                        chat: id,
                        ...describeError(err),
                    });
                    // Other failures leave what is known.
                    const status = (
                        err as { response?: { status?: number } } | null
                    )?.response?.status;
                    if (status !== 403 && status !== 404) return;
                    setFetched(undefined);
                    if (status === 403) setForbidden(true);
                    else setNotFound(true);
                });
        });
        return () => {
            cancelled = true;
            stop();
        };
    }, [api, getLogger, id, keep, needsFetch, onConnected, workspaceId]);

    // Out of the list (a public channel's preview): read again when it
    // changes (made closed or private: no longer readable), gone when
    // deleted.
    React.useEffect(() => {
        if (!needsFetch || !workspaceId || !id) return;
        return subscribe((frame) => {
            if (
                frame.type !== 'chat.event' ||
                frame.workspace !== workspaceId ||
                frame.chat !== id
            ) {
                return;
            }
            const type = (frame.data as { type?: string } | undefined)?.type;
            if (type === 'chat.deleted') {
                setFetched(undefined);
                setNotFound(true);
            } else if (type === 'chat.updated') {
                setRound((r) => r + 1);
            }
        });
    }, [id, needsFetch, subscribe, workspaceId]);

    // A change made here: hiding it keeps it out of the list.
    const update = React.useCallback(
        (chat: Chat) => {
            if (chat.membership && !chat.membership.hidden) {
                hiddenHere.current = null;
                upsert(chat);
            } else {
                if (chat.membership?.hidden) hiddenHere.current = chat.id;
                setFetched(chat);
            }
        },
        [upsert],
    );

    return {
        chat: listed ?? fetched,
        forbidden,
        loading: !ready || loading,
        notFound,
        update,
    };
}
