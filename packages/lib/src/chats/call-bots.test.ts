import {
    callBots,
    callBotsKey,
    type ICallBot,
    readBotLeft,
    withBotRights,
} from '@busypeople/lib/chats/call-bots';
import type { CallsrestCallOutput as Call } from '@busypeople/server/client/api';

import { describe, it } from 'vitest';

const bot = (b: Partial<ICallBot> = {}): ICallBot => ({
    id: 'b1',
    integration: 'i1',
    invited_at: '',
    name: 'Minutes',
    state: 'listening',
    user: 'u1',
    ...b,
});

const call = (c: Partial<Call> = {}) =>
    ({ id: 'c1', participants: [], ...c }) as Call;

describe.concurrent('@busypeople/lib/chats/call-bots', () => {
    it.concurrent('reads the bots of a call', ({ expect }) => {
        // An older server names none.
        expect(callBots(call())).toEqual([]);
        expect(callBots(null)).toEqual([]);
        expect(callBots(call({ bots: [bot()] }))).toEqual([bot()]);
        expect(
            callBots(call({ bots: [bot({ state: 'dozing' as 'listening' })] })),
        ).toEqual([bot()]);
        expect(callBotsKey(call({ bots: [bot()] }))).toBe('b1:listening');
    });

    it.concurrent('reads the bot that left', ({ expect }) => {
        const left = (reason: string) => ({ bot_left: { id: 'b1', reason } });
        expect(readBotLeft(left('expired'))).toEqual({
            id: 'b1',
            reason: 'expired',
        });
        expect(readBotLeft(left('new'))?.reason).toBe('removed');
        expect(readBotLeft({})).toBeNull();
        expect(readBotLeft(undefined)).toBeNull();
    });

    it.concurrent('keeps the rights the API gave', ({ expect }) => {
        const known = call({
            bots: [bot()],
            can_invite_bot: false,
            can_remove_bot: true,
        });
        // An event says nothing of them.
        const rights = (next: Call, from: Call | null = known) => {
            const c = withBotRights(from, next);
            return [c.can_invite_bot, c.can_remove_bot];
        };
        expect(rights(call({ bots: [bot({ state: 'invited' })] }))).toEqual([
            false,
            true,
        ]);
        // Another bot, none, another call or none known: not known.
        expect(rights(call({ bots: [bot({ id: 'b2' })] }))).toEqual([
            false,
            false,
        ]);
        expect(rights(call({ bots: [] }))).toEqual([false, false]);
        expect(rights(call({ bots: [bot()], id: 'c2' }))).toEqual([
            false,
            false,
        ]);
        expect(rights(call({ bots: [bot()] }), null)).toEqual([false, false]);
        // The API says so itself.
        expect(
            rights(
                call({ bots: [], can_invite_bot: true, can_remove_bot: false }),
            ),
        ).toEqual([true, false]);
    });
});
