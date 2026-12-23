import { newKeyPackages } from '@busypeople/lib/e2ee/device';
import { newSigningKeyPair } from '@busypeople/lib/e2ee/identity';
import {
    changedUsers,
    pickKeyPackages,
    planMembership,
} from '@busypeople/lib/e2ee/membership';

import { describe, it } from 'vitest';

const ALICE = '01900000-0000-7000-8000-0000000000a1';
const BOB = '01900000-0000-7000-8000-0000000000b1';

describe('membership plans', () => {
    it('adds missing devices and removes the others', ({ expect }) => {
        const kept = newSigningKeyPair().publicKey;
        const gone = newSigningKeyPair().publicKey;
        const fresh = newSigningKeyPair().publicKey;
        const plan = planMembership(
            [
                { deviceKey: kept, leaf: 0, userId: ALICE },
                { deviceKey: gone, leaf: 1, userId: ALICE },
                // The same key under another user is not the same device.
                { deviceKey: kept, leaf: 2, userId: BOB },
            ],
            [
                { deviceId: 'd1', deviceKey: kept, userId: ALICE },
                { deviceId: 'd2', deviceKey: fresh, userId: BOB },
            ],
        );
        expect(plan.remove).toEqual([1, 2]);
        expect(plan.add.map((d) => d.deviceId)).toEqual(['d2']);
    });

    it('tells whose devices changed, whatever their leaves', ({ expect }) => {
        const [a, b, c] = [1, 2, 3].map(() => newSigningKeyPair().publicKey);
        const before = [
            { deviceKey: a, leaf: 0, userId: ALICE },
            { deviceKey: b, leaf: 1, userId: BOB },
        ];
        expect(
            changedUsers(before, [
                { deviceKey: b, leaf: 0, userId: BOB },
                { deviceKey: a, leaf: 3, userId: ALICE },
            ]).size,
        ).toBe(0);
        // One added, then one removed.
        const added = [...before, { deviceKey: c, leaf: 2, userId: ALICE }];
        expect([...changedUsers(before, added)]).toEqual([ALICE]);
        expect([...changedUsers(added, before)]).toEqual([ALICE]);
    });

    it('only takes key packages signed by the device', async ({ expect }) => {
        const bob = newSigningKeyPair();
        const other = newSigningKeyPair();
        const [own] = await newKeyPackages(BOB, bob, 1);
        const [foreign] = await newKeyPackages(BOB, other, 1);
        const device = {
            deviceId: 'd2',
            deviceKey: bob.publicKey,
            userId: BOB,
        };
        expect(
            pickKeyPackages(
                [device],
                [{ device: 'd2', key_package: own.encoded, user: BOB }],
            ),
        ).toHaveLength(1);
        // A package of another key, offered for that device: refused.
        expect(
            pickKeyPackages(
                [device],
                [{ device: 'd2', key_package: foreign.encoded, user: BOB }],
            ),
        ).toEqual([]);
        expect(
            pickKeyPackages(
                [device],
                [{ device: 'd2', key_package: 'garbage', user: BOB }],
            ),
        ).toEqual([]);
    });
});
