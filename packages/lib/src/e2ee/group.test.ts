import { equalBytes } from '@busypeople/lib/e2ee/bytes';
import { newKeyPackages } from '@busypeople/lib/e2ee/device';
import { openMessage, sealMessage } from '@busypeople/lib/e2ee/envelope';
import {
    applyCommit,
    commitMembers,
    currentEpoch,
    decodeGroup,
    encodeGroup,
    groupEpoch,
    groupMembers,
    joinFromWelcome,
    keyPackageDevice,
    newGroup,
    readKeyPackage,
} from '@busypeople/lib/e2ee/group';
import { newSigningKeyPair } from '@busypeople/lib/e2ee/identity';

import { describe, it } from 'vitest';

const CHAT = '01900000-0000-7000-8000-00000000c001';
const ALICE = '01900000-0000-7000-8000-0000000000a1';
const BOB = '01900000-0000-7000-8000-0000000000b1';
const MESSAGE = '01900000-0000-7000-8000-00000000d001';

async function device(userId: string) {
    const keys = newSigningKeyPair();
    const packages = await newKeyPackages(userId, keys, 3);
    return { keys, packages, userId };
}

describe('chat groups', () => {
    it('adds devices, agrees on read keys, and removes them', async ({
        expect,
    }) => {
        const laptop = await device(ALICE);
        const phone = await device(ALICE);
        const bob = await device(BOB);

        // The creator's device makes the group alone, at epoch 0.
        let alice = await newGroup(CHAT, laptop.packages[0]);
        expect(groupEpoch(alice)).toBe(0);

        // Then adds Bob and its other device (packages as the server
        // hands them out).
        const claimed = [phone.packages[1], bob.packages[2]].map((p) =>
            readKeyPackage(p.encoded),
        );
        expect(keyPackageDevice(claimed[1])).toEqual({
            deviceKey: bob.keys.publicKey,
            userId: BOB,
        });
        const added = await commitMembers(alice, { add: claimed, remove: [] });
        expect(added.epoch).toBe(0);
        alice = added.state;
        expect(groupEpoch(alice)).toBe(1);

        // Each joins from the same welcome, with its own package.
        const joinedBob = await joinFromWelcome(added.welcome!, bob.packages);
        expect(joinedBob.used.encoded).toBe(bob.packages[2].encoded);
        let bobState = joinedBob.state;
        const phoneState = (
            await joinFromWelcome(added.welcome!, phone.packages)
        ).state;

        const aliceEpoch = await currentEpoch(alice);
        const bobEpoch = await currentEpoch(bobState);
        expect(equalBytes(aliceEpoch.key, bobEpoch.key)).toBe(true);
        expect(
            groupMembers(bobState)
                .map((m) => m.userId)
                .sort(),
        ).toEqual([ALICE, ALICE, BOB]);

        // A message from Alice's laptop reads on Bob's device.
        const place = { chatId: CHAT, epoch: 1, messageId: MESSAGE };
        const ciphertext = sealMessage(
            place,
            aliceEpoch.key,
            { body: 'Hello <@' + BOB + '>' },
            laptop.keys,
        );
        expect(
            openMessage({ ...place, senderId: ALICE }, bobEpoch, ciphertext),
        ).toEqual({ content: { body: 'Hello <@' + BOB + '>' } });
        // Not as someone else, nor at another place.
        expect(
            openMessage({ ...place, senderId: BOB }, bobEpoch, ciphertext),
        ).toEqual({ failure: 'invalid' });
        expect(
            openMessage(
                { ...place, messageId: CHAT, senderId: ALICE },
                bobEpoch,
                ciphertext,
            ),
        ).toEqual({ failure: 'invalid' });
        expect(
            openMessage({ ...place, senderId: ALICE }, undefined, ciphertext),
        ).toEqual({ failure: 'missing-key' });

        // A group state survives a round trip through storage.
        bobState = decodeGroup(encodeGroup(bobState));

        // Bob removes Alice's phone: the others move on, the phone can't.
        const phoneLeaf = groupMembers(bobState).find((m) =>
            equalBytes(m.deviceKey, phone.keys.publicKey),
        )!.leaf;
        const removal = await commitMembers(bobState, {
            add: [],
            remove: [phoneLeaf],
        });
        bobState = removal.state;
        alice = await applyCommit(alice, removal.commit);
        expect(groupEpoch(alice)).toBe(2);
        expect(
            equalBytes(
                (await currentEpoch(alice)).key,
                (await currentEpoch(bobState)).key,
            ),
        ).toBe(true);
        expect(groupMembers(alice)).toHaveLength(2);
        await expect(applyCommit(phoneState, removal.commit)).rejects.toThrow(
            'removed from the group',
        );
        expect(
            equalBytes(
                (await currentEpoch(phoneState)).key,
                (await currentEpoch(alice)).key,
            ),
        ).toBe(false);
    });

    it('refuses a welcome made for none of its packages', async ({
        expect,
    }) => {
        const laptop = await device(ALICE);
        const bob = await device(BOB);
        const stranger = await device(BOB);
        const added = await commitMembers(
            await newGroup(CHAT, laptop.packages[0]),
            { add: [readKeyPackage(bob.packages[0].encoded)], remove: [] },
        );
        await expect(
            joinFromWelcome(added.welcome!, stranger.packages),
        ).rejects.toThrow('no key package');
    });
});
