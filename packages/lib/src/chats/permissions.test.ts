import {
    chatPermissions,
    type IPermissionChat,
    readOnlyReason,
} from '@busypeople/lib/chats/permissions';

import { describe, it } from 'vitest';

const chat = (c: Partial<IPermissionChat> = {}): IPermissionChat => ({
    kind: 'channel',
    members_can_invite: false,
    state: 'open',
    visibility: 'public',
    ...c,
});
const member = { role: 'member' as const };
const admin = { role: 'admin' as const };
const user = { workspaceAdmin: false };
const wsAdmin = { workspaceAdmin: true };

describe.concurrent('@busypeople/lib/chats/permissions', () => {
    describe.concurrent('channels', () => {
        it.concurrent(
            'lets anyone read a public channel, and join it to write',
            ({ expect }) => {
                const p = chatPermissions(chat(), user);
                expect(p).toMatchObject({
                    join: true,
                    preview: true,
                    read: true,
                    write: false,
                });
                const closed = chatPermissions(
                    chat({ visibility: 'closed' }),
                    user,
                );
                expect(closed).toMatchObject({ preview: false, read: false });
                const joined = chatPermissions(
                    chat({ membership: member }),
                    user,
                );
                expect(joined).toMatchObject({ preview: false, read: true });
            },
        );

        it.concurrent(
            'lets only workspace admins join a closed one',
            ({ expect }) => {
                const closed = chat({ visibility: 'closed' });
                expect(chatPermissions(closed, user).join).toBe(false);
                expect(chatPermissions(closed, wsAdmin)).toMatchObject({
                    join: true,
                    recorded: true,
                });
                const priv = chat({ visibility: 'private' });
                expect(chatPermissions(priv, wsAdmin).join).toBe(false);
            },
        );

        it.concurrent(
            'gives members of a public channel invites',
            ({ expect }) => {
                const p = chatPermissions(chat({ membership: member }), user);
                expect(p).toMatchObject({
                    invite: true,
                    leave: true,
                    read: true,
                    rename: false,
                    roles: false,
                    write: true,
                });
            },
        );

        it.concurrent(
            'lets members of a closed channel invite when allowed',
            ({ expect }) => {
                const closed = chat({
                    membership: member,
                    visibility: 'closed',
                });
                expect(chatPermissions(closed, user).invite).toBe(false);
                expect(
                    chatPermissions(
                        { ...closed, members_can_invite: true },
                        user,
                    ).invite,
                ).toBe(true);
            },
        );

        it.concurrent(
            'gives channel admins everything, unrecorded',
            ({ expect }) => {
                const p = chatPermissions(chat({ membership: admin }), user);
                expect(p).toMatchObject({
                    archive: true,
                    ban: true,
                    delete: true,
                    recorded: false,
                    remove: true,
                    rename: true,
                    roles: true,
                    settings: true,
                });
            },
        );

        it.concurrent('keeps pending members from reading', ({ expect }) => {
            const p = chatPermissions(
                chat({ membership: { pending: true, role: 'member' } }),
                user,
            );
            expect(p).toMatchObject({ leave: true, read: false, write: false });
        });
    });

    describe.concurrent('the default channel', () => {
        it.concurrent(
            'keeps everyone in it: no leaving, removing, banning, hiding; bots may be added',
            ({ expect }) => {
                const general = chat({ is_default: true, membership: admin });
                expect(chatPermissions(general, wsAdmin)).toMatchObject({
                    archive: false,
                    ban: false,
                    delete: false,
                    hide: false,
                    invite: true,
                    leave: false,
                    remove: false,
                    rename: true,
                    settings: false,
                    write: true,
                });
            },
        );

        it.concurrent(
            'keeps @channel to admins once over 1,000 members',
            ({ expect }) => {
                const big = chat({
                    is_default: true,
                    members_count: 1001,
                    membership: member,
                });
                expect(chatPermissions(big, user).everyone).toBe(false);
                expect(chatPermissions(big, wsAdmin).everyone).toBe(true);
                const small = chat({
                    is_default: true,
                    members_count: 1000,
                    membership: member,
                });
                expect(chatPermissions(small, user).everyone).toBe(true);
                const other = chat({ members_count: 5000, membership: member });
                expect(chatPermissions(other, user).everyone).toBe(true);
                const dm = chat({ kind: 'direct', membership: member });
                expect(chatPermissions(dm, user).everyone).toBe(false);
            },
        );

        it.concurrent('lets other channels be hidden', ({ expect }) => {
            expect(
                chatPermissions(chat({ membership: member }), user).hide,
            ).toBe(true);
            expect(chatPermissions(chat(), user).hide).toBe(false);
        });
    });

    describe.concurrent('groups', () => {
        it.concurrent('lets any member rename and invite', ({ expect }) => {
            const p = chatPermissions(
                chat({
                    kind: 'group',
                    membership: member,
                    visibility: 'closed',
                }),
                user,
            );
            expect(p).toMatchObject({
                archive: false,
                invite: true,
                remove: false,
                rename: true,
            });
        });

        it.concurrent(
            'leaves archiving and removing to workspace admins, never deleting',
            ({ expect }) => {
                const p = chatPermissions(
                    chat({
                        kind: 'group',
                        membership: member,
                        visibility: 'closed',
                    }),
                    wsAdmin,
                );
                expect(p).toMatchObject({
                    archive: true,
                    delete: false,
                    recorded: true,
                    remove: true,
                });
            },
        );
    });

    it.concurrent(
        'allows no change at all in direct chats, even to admins',
        ({ expect }) => {
            const direct = chat({
                kind: 'direct',
                membership: member,
                visibility: 'private',
            });
            expect(chatPermissions(direct, user)).toMatchObject({
                invite: false,
                leave: false,
                remove: false,
                rename: false,
                write: true,
            });
            expect(chatPermissions(direct, wsAdmin)).toMatchObject({
                archive: false,
                delete: false,
            });
        },
    );

    it.concurrent(
        'allows no rename, invite, archive or delete in topics',
        ({ expect }) => {
            const p = chatPermissions(
                chat({
                    kind: 'topic',
                    membership: admin,
                    visibility: 'closed',
                }),
                user,
            );
            expect(p).toMatchObject({
                archive: false,
                delete: false,
                invite: false,
                leave: true,
                rename: false,
            });
        },
    );

    it.concurrent('makes closed and archived chats read-only', ({ expect }) => {
        for (const state of ['closed', 'archived'] as const) {
            const p = chatPermissions(chat({ membership: admin, state }), user);
            expect(p).toMatchObject({ read: true, write: false });
        }
        const archived = chatPermissions(
            chat({ membership: admin, state: 'archived' }),
            user,
        );
        expect(archived).toMatchObject({ invite: false, rename: false });
    });

    it.concurrent('tells why a chat is read-only', ({ expect }) => {
        expect(readOnlyReason(chat())).toBe(null);
        expect(readOnlyReason(chat({ state: 'archived' }))).toBe('archived');
        expect(readOnlyReason(chat({ kind: 'topic', state: 'closed' }))).toBe(
            'topic',
        );
        // Direct chats are private: closed, the other person left.
        expect(
            readOnlyReason(
                chat({
                    kind: 'direct',
                    state: 'closed',
                    visibility: 'private',
                }),
            ),
        ).toBe('direct');
        // With a bot (never private): its integration was removed, unless
        // the reader is the one who left.
        const withBot = chat({ kind: 'direct', visibility: 'closed' });
        const closed = { ...withBot, state: 'closed' as const };
        expect(readOnlyReason(closed, { bot: true })).toBe('bot');
        expect(readOnlyReason(closed, { bot: true, readerLeft: true })).toBe(
            'closed',
        );
        expect(readOnlyReason(withBot, { bot: true })).toBe(null);
        expect(
            readOnlyReason(
                chat({ kind: 'group', state: 'closed', visibility: 'private' }),
            ),
        ).toBe('private');
        expect(readOnlyReason(chat({ state: 'closed' }))).toBe('closed');
    });

    it.concurrent('refuses writes outside working hours', ({ expect }) => {
        const joined = chat({ membership: admin });
        expect(chatPermissions(joined, user).write).toBe(true);
        const off = chatPermissions(joined, {
            ...user,
            outsideWorkHours: true,
        });
        // Reading and managing the chat stay.
        expect(off).toMatchObject({ read: true, rename: true, write: false });
    });
});
