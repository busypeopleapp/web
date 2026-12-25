import {
    drainGraceEnd,
    embeddedTakesCalls,
    hostVariables,
    isLastInService,
    removalStep,
    unreachableFor,
} from '@busypeople/app/pages/admin/call-nodes/nodes';
import type { CallnodesNodeOutput } from '@busypeople/server/client/api';

import { describe, it } from 'vitest';

const make = (change: Partial<CallnodesNodeOutput>) =>
    ({
        accepts_calls: true,
        embedded: false,
        health: 'up',
        id: 'a',
        in_use: false,
        kind: 'sfu',
        relays: null,
        state: 'active',
        state_changed_at: '2026-12-25T10:00:00Z',
        ...change,
    }) as CallnodesNodeOutput;

describe.concurrent('call nodes', () => {
    it.concurrent('knows the last SFU taking calls', ({ expect }) => {
        const a = make({});
        expect(isLastInService([a], a)).toBe(true);
        expect(isLastInService([a, make({ id: 'b' })], a)).toBe(false);
        expect(
            isLastInService([a, make({ accepts_calls: false, id: 'b' })], a),
        ).toBe(true);
    });

    it.concurrent('knows the last TURN node in service', ({ expect }) => {
        const turn = { accepts_calls: null, kind: 'turn' } as const;
        const a = make(turn);
        const b = make({ ...turn, id: 'b' });
        expect(isLastInService([a, make({ id: 'sfu' })], a)).toBe(true);
        expect(isLastInService([a, b], a)).toBe(false);
        expect(isLastInService([a, { ...b, health: 'down' }], a)).toBe(true);
        expect(isLastInService([a, { ...b, state: 'draining' }], a)).toBe(true);
    });

    it.concurrent('sees the embedded SFU taking calls', ({ expect }) => {
        expect(embeddedTakesCalls([make({})])).toBe(false);
        expect(embeddedTakesCalls([make({ embedded: true })])).toBe(true);
        expect(
            embeddedTakesCalls([
                make({ accepts_calls: false, embedded: true }),
            ]),
        ).toBe(false);
    });

    it.concurrent('goes from draining to deleting', ({ expect }) => {
        expect(removalStep(make({}))).toBe('drain');
        expect(removalStep(make({ health: 'down', in_use: true }))).toBe(
            'drain',
        );
        expect(removalStep(make({ in_use: true, state: 'draining' }))).toBe(
            'wait',
        );
        expect(removalStep(make({ state: 'draining' }))).toBe('delete');
        // Never connected, or lost: nothing to drain.
        expect(removalStep(make({ health: 'registered' }))).toBe('delete');
        expect(removalStep(make({ health: 'lost' }))).toBe('delete');
    });

    it.concurrent('says until when a drained TURN is in use', ({ expect }) => {
        const drained = make({
            in_use: true,
            kind: 'turn',
            relays: 0,
            state: 'draining',
        });
        expect(drainGraceEnd(drained)?.toISOString()).toBe(
            '2026-12-25T10:01:00.000Z',
        );
        expect(drainGraceEnd({ ...drained, relays: 2 })).toBeNull();
        expect(drainGraceEnd({ ...drained, in_use: false })).toBeNull();
        expect(drainGraceEnd({ ...drained, kind: 'sfu' })).toBeNull();
    });

    it.concurrent('names the nodes away from a key', ({ expect }) => {
        const nodes = [
            make({ health: 'down' }),
            make({ health: 'down', id: 't', kind: 'turn' }),
            make({ health: 'lost', id: 'l' }),
            make({ id: 'u' }),
        ];
        const ids = (kind: string) =>
            unreachableFor(nodes, { kind }).map((n) => n.id);
        expect(ids('room')).toEqual(['a']);
        expect(ids('turn')).toEqual(['t']);
    });

    it.concurrent('writes the variables of the host', ({ expect }) => {
        expect(hostVariables('turn', 'https://api', 'bpn_x')).toBe(
            'TURN_CONTROL_URL=https://api\nTURN_CONTROL_KEY=bpn_x',
        );
        expect(hostVariables('sfu', 'https://api', 'bpn_x')).toContain(
            'SFU_CONTROL_KEY=bpn_x',
        );
    });
});
