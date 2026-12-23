import * as React from 'react';

import { mentionedOutside } from '@busypeople/lib/chats/messages';
import { describeError } from '@busypeople/lib/error/describe';
import { getServiceError } from '@busypeople/lib/error/service.error';
import type { ChatsChatOutput as Chat } from '@busypeople/server/client/api';
import useAPI from '@busypeople/ui/hooks/api/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useRealtime from '@busypeople/ui/hooks/realtime/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';

/** The server's largest page of members. */
const MEMBERS_PAGE = 100;

/**
 * The prompt under a message the user sent, about people it mentions who
 * aren't in the channel:
 * - `ask`: who's missing, maybe with "Invite them";
 * - `adding`: being added;
 * - `added`: added;
 * - `failed`: not added, the server's reason said.
 */
export type MentionInvite =
    | { state: 'added' | 'adding' | 'ask'; users: string[] }
    | { reason: string; state: 'failed'; users: string[] };

/**
 * People mentioned in a channel who aren't its members, after the user
 * sends a message: a prompt under it (only for them, never sent) to invite
 * them, until they joined, it's dismissed, the chat changes or the page
 * reloads. Only for channels that aren't private (adding someone to a
 * private chat goes through its encryption, and direct chats and groups
 * have their own ways).
 */
export function useMentionInvites(chat: Chat, me: string) {
    const { chats: api } = useAPI();
    const { workspace } = useWorkspace();
    const { onConnected, subscribe } = useRealtime();
    const { getLogger } = useLogger();
    const logger = React.useMemo(
        () =>
            getLogger('@busypeople/app/pages/workspace/chats:mention-invites'),
        [getLogger],
    );
    const workspaceId = workspace?.id;
    const chatId = chat.id;
    const applies = chat.kind === 'channel' && chat.visibility !== 'private';

    // The channel's members, read whole once asked, then kept up to date.
    const members = React.useRef<null | Promise<Set<string>>>(null);
    const [invites, setInvites] = React.useState<
        ReadonlyMap<string, MentionInvite>
    >(new Map());

    // Another chat: nothing kept.
    React.useEffect(() => {
        members.current = null;
        setInvites(new Map());
    }, [/* effect dep */ chatId]);

    const readMembers = React.useCallback(async () => {
        if (!workspaceId) return new Set<string>();
        const ids = new Set<string>();
        for (let offset = 0; ; offset += MEMBERS_PAGE) {
            const page = (
                await api.chatsIdMembersGet(
                    workspaceId,
                    chatId,
                    `items=${offset}-${offset + MEMBERS_PAGE - 1}`,
                )
            ).data.list;
            for (const m of page) ids.add(m.user);
            if (page.length < MEMBERS_PAGE) return ids;
        }
    }, [api, chatId, workspaceId]);

    // Joined: members now, and prompts naming only them go.
    const joined = React.useCallback((users: string[]) => {
        void members.current?.then((ids) => {
            for (const u of users) ids.add(u);
        });
        setInvites((current) => {
            let changed = false;
            const next = new Map(current);
            for (const [message, invite] of current) {
                if (invite.state === 'added') continue;
                const left = invite.users.filter((u) => !users.includes(u));
                if (left.length === invite.users.length) continue;
                changed = true;
                if (left.length) next.set(message, { ...invite, users: left });
                else next.delete(message);
            }
            return changed ? next : current;
        });
    }, []);

    React.useEffect(() => {
        if (!applies || !workspaceId) return;
        return subscribe((frame) => {
            if (
                frame.type !== 'chat.event' ||
                frame.workspace !== workspaceId ||
                frame.chat !== chatId
            ) {
                return;
            }
            const event = frame.data as
                undefined | { data?: { users?: string[] }; type?: string };
            if (event?.type === 'member.joined' && event.data?.users) {
                joined(event.data.users);
            }
        });
    }, [applies, chatId, joined, subscribe, workspaceId]);

    // Who joined while away isn't told again: read whole when next asked.
    React.useEffect(
        () =>
            onConnected(({ reconnected }) => {
                if (reconnected) members.current = null;
            }),
        [onConnected],
    );

    /** A message was sent: who it mentions outside the channel, asked. */
    const noteSent = React.useCallback(
        (messageId: string, body: string) => {
            if (!applies) return;
            if (!mentionedOutside(body, me, new Set()).length) return;
            members.current ??= readMembers().catch((err: unknown) => {
                members.current = null;
                throw err;
            });
            members.current
                .then((ids) => {
                    const missing = mentionedOutside(body, me, ids);
                    if (!missing.length) return;
                    setInvites((current) =>
                        new Map(current).set(messageId, {
                            state: 'ask',
                            users: missing,
                        }),
                    );
                })
                .catch((err: unknown) =>
                    logger.debug('could not read the channel members', {
                        chat: chatId,
                        ...describeError(err),
                    }),
                );
        },
        [applies, chatId, logger, me, readMembers],
    );

    /** Adds the people a prompt names to the channel. */
    const invite = React.useCallback(
        (messageId: string) => {
            const asked = invites.get(messageId);
            if (!asked || !workspaceId) return;
            const set = (next: MentionInvite) =>
                setInvites((current) => new Map(current).set(messageId, next));
            set({ state: 'adding', users: asked.users });
            api.chatsIdMembersPost(workspaceId, chatId, { users: asked.users })
                .then(() => {
                    void members.current?.then((ids) => {
                        for (const u of asked.users) ids.add(u);
                    });
                    set({ state: 'added', users: asked.users });
                })
                .catch((err: unknown) => {
                    logger.debug('could not add the people mentioned', {
                        chat: chatId,
                        ...describeError(err),
                    });
                    set({
                        reason: getServiceError(err)?.message ?? '',
                        state: 'failed',
                        users: asked.users,
                    });
                });
        },
        [api, chatId, invites, logger, workspaceId],
    );

    /** Removes a prompt. */
    const dismiss = React.useCallback((messageId: string) => {
        setInvites((current) => {
            const next = new Map(current);
            next.delete(messageId);
            return next;
        });
    }, []);

    return { dismiss, invite, invites, noteSent };
}
