import {
    applyCallEvent,
    callGuests,
    callPayload,
    callPeople,
    formatCallDuration,
    shouldRing,
} from '@busypeople/lib/chats/calls';
import type { CallsrestCallOutput as Call } from '@busypeople/server/client/api';

import { describe, it } from 'vitest';

const call = (c: Partial<Call> = {}): Call => ({
    bots: [],
    can_invite_bot: false,
    can_remove_bot: false,
    chat: 'chat',
    id: 'call',
    kind: 'audio',
    participants: [
        { device: 'd1', external: false, joined_at: '', user: 'alice' },
        {
            device: 'd2',
            external: false,
            joined_at: '',
            left_at: 'x',
            user: 'bob',
        },
    ],
    ring: true,
    started_at: '',
    started_by: 'alice',
    ...c,
});

describe.concurrent('@busypeople/lib/chats/calls', () => {
    it.concurrent('reads a call message payload', ({ expect }) => {
        expect(
            callPayload({ call: 'c', kind: 'video', state: 'missed' }),
        ).toEqual({ call: 'c', kind: 'video', state: 'missed' });
        // An unknown or older reason ("ended"): nobody was left.
        expect(callPayload({ call: 'c', state: 'ended' })?.state).toBe('');
        expect(callPayload({ call: 'c', state: 'weird' })?.state).toBe('');
        expect(
            callPayload({ call: 'c', ended_by: 'u1', state: 'admin' }),
        ).toEqual({ call: 'c', ended_by: 'u1', kind: 'audio', state: 'admin' });
        expect(callPayload({ call: 'c', state: 3 })).toBeNull();
        expect(callPayload({ voice: {} })).toBeNull();
    });

    it.concurrent('names the guests of a call', ({ expect }) => {
        const guest = { device: 'd3', external: true, joined_at: '' };
        expect([
            ...callGuests({
                participants: [
                    ...call().participants,
                    { ...guest, name: 'Joe', user: 'g1' },
                    { ...guest, user: 'g2' },
                ],
            }),
        ]).toEqual([
            ['g1', 'Joe'],
            ['g2', ''],
        ]);
    });

    it.concurrent('says how long a call lasted', ({ expect }) => {
        expect(formatCallDuration(42)).toBe('42 s');
        expect(formatCallDuration(12 * 60 + 20)).toBe('12 min');
        expect(formatCallDuration(65 * 60)).toBe('1 h 05');
    });

    it.concurrent('knows who is in a call, and when to ring', ({ expect }) => {
        expect(callPeople(call())).toEqual(['alice']);
        expect(shouldRing(call(), 'bob')).toBe(true);
        // Not for who started it, nor once joined or over, nor huddles.
        expect(shouldRing(call(), 'alice')).toBe(false);
        expect(shouldRing(call({ ended_at: 'x' }), 'bob')).toBe(false);
        expect(shouldRing(call({ ring: false }), 'bob')).toBe(false);
        expect(
            shouldRing(
                call({
                    participants: [
                        {
                            device: 'd3',
                            external: false,
                            joined_at: '',
                            user: 'bob',
                        },
                    ],
                }),
                'bob',
            ),
        ).toBe(false);
    });

    it.concurrent('follows the calls going on', ({ expect }) => {
        let calls = applyCallEvent(new Map(), 'chat', {
            data: call(),
            type: 'call.started',
        });
        expect(calls.get('chat')?.id).toBe('call');
        calls = applyCallEvent(calls, 'chat', {
            data: call({ ended_at: 'x' }),
            type: 'call.updated',
        });
        expect(calls.has('chat')).toBe(false);
        calls = applyCallEvent(calls, 'chat', {
            data: call(),
            type: 'call.started',
        });
        expect(
            applyCallEvent(calls, 'chat', { type: 'call.ended' }).has('chat'),
        ).toBe(false);
    });
});
