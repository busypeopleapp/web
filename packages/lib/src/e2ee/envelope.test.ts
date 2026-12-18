import { openMessage, sealMessage } from '@busypeople/lib/e2ee/envelope';
import { newSigningKeyPair } from '@busypeople/lib/e2ee/identity';

import { describe, it } from 'vitest';

const CHAT = '01900000-0000-7000-8000-00000000c001';
const MESSAGE = '01900000-0000-7000-8000-00000000d001';
const ALICE = '01900000-0000-7000-8000-0000000000a1';

describe('sealed messages', () => {
    it('carries reactions, files and voice messages', ({ expect }) => {
        const device = newSigningKeyPair();
        const epoch = {
            key: crypto.getRandomValues(new Uint8Array(32)),
            members: [{ deviceKey: device.publicKey, userId: ALICE }],
        };
        const place = { chatId: CHAT, epoch: 3, messageId: MESSAGE };
        for (const content of [
            {
                body: '',
                reaction: { emoji: '👍', message: CHAT, on: true },
            },
            {
                body: 'see attached',
                files: [
                    {
                        height: 600,
                        id: CHAT,
                        key: 'a2V5',
                        mimeType: 'image/png',
                        name: 'plan.png',
                        size: 1234,
                        width: 800,
                    },
                ],
            },
            {
                body: '',
                voice: { duration_ms: 3200, waveform: [1, 200, 30] },
            },
        ]) {
            const sealed = sealMessage(place, epoch.key, content, device);
            expect(
                openMessage({ ...place, senderId: ALICE }, epoch, sealed),
            ).toEqual({ content });
        }
    });
});
