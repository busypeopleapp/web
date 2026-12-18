import type { ISealedReaction } from '@busypeople/lib/chats/reactions';
import {
    concatBytes,
    equalBytes,
    fromBase64,
    toBase64,
    uuidToBytes,
} from '@busypeople/lib/e2ee/bytes';
import type { IPrivateFile } from '@busypeople/lib/e2ee/files';
import type { IEpoch } from '@busypeople/lib/e2ee/group';
import {
    type ISigningKeyPair,
    sign,
    verify,
} from '@busypeople/lib/e2ee/identity';

import { gcm } from '@noble/ciphers/aes.js';

const VERSION = 1;
const AAD_PREFIX = new TextEncoder().encode('BP-MSG-1');
const NONCE_LENGTH = 12;

/** What a private message says: everything the server must not read. */
export interface IPrivateContent {
    /** Markdown, mentions as `<@id>` tokens, like plain messages. */
    body: string;
    /** Its files (in the order of the message's `files`), with their keys. */
    files?: IPrivateFile[];
    /**
     * Only a reaction to another message (the body empty): shown on that
     * message, not as a message.
     */
    reaction?: ISealedReaction;
    /** A voice message: its length and waveform (its audio in `files`). */
    voice?: { duration_ms: number; waveform?: number[] };
}

/** Where a message is: its chat, its id and its epoch, bound to it. */
interface IPlace {
    chatId: string;
    epoch: number;
    messageId: string;
}

function associatedData({ chatId, epoch, messageId }: IPlace): Uint8Array {
    const epochBytes = new Uint8Array(8);
    new DataView(epochBytes.buffer).setBigUint64(0, BigInt(epoch));
    return concatBytes(
        AAD_PREFIX,
        uuidToBytes(chatId),
        uuidToBytes(messageId),
        epochBytes,
    );
}

/**
 * Encrypts a message with its epoch's read key (AES-256-GCM), signed by
 * the sending device's MLS key: the read key proves membership, the
 * signature which device (and so which person) wrote it. The chat, the
 * message id and the epoch are bound, so a ciphertext can't be moved.
 */
export function sealMessage(
    place: IPlace,
    key: Uint8Array,
    content: IPrivateContent,
    device: ISigningKeyPair,
): string {
    const ad = associatedData(place);
    const plain = new TextEncoder().encode(JSON.stringify(content));
    const signature = sign(concatBytes(ad, plain), device.secretKey);
    const payload = concatBytes(device.publicKey, signature, plain);
    const nonce = crypto.getRandomValues(new Uint8Array(NONCE_LENGTH));
    const sealed = gcm(key, nonce, ad).encrypt(payload);
    return toBase64(concatBytes(new Uint8Array([VERSION]), nonce, sealed));
}

/** Why a message can't be shown. */
export type OpenFailure =
    /** No read key for its epoch on this device (joined later…). */
    | 'missing-key'
    /** Not readable, or not signed by a device of its sender then. */
    | 'invalid';

/**
 * Decrypts a message and checks it was signed by a device of `senderId`
 * that was in the group at its epoch.
 */
export function openMessage(
    place: IPlace & { senderId: string },
    epoch: IEpoch | undefined,
    ciphertext: string,
): { content: IPrivateContent } | { failure: OpenFailure } {
    if (!epoch) return { failure: 'missing-key' };
    try {
        const bytes = fromBase64(ciphertext);
        if (bytes[0] !== VERSION) return { failure: 'invalid' };
        const ad = associatedData(place);
        const payload = gcm(
            epoch.key,
            bytes.slice(1, 1 + NONCE_LENGTH),
            ad,
        ).decrypt(bytes.slice(1 + NONCE_LENGTH));
        const deviceKey = payload.slice(0, 32);
        const signature = payload.slice(32, 96);
        const plain = payload.slice(96);
        const member = epoch.members.some(
            (m) =>
                m.userId === place.senderId &&
                equalBytes(m.deviceKey, deviceKey),
        );
        if (!member || !verify(signature, concatBytes(ad, plain), deviceKey)) {
            return { failure: 'invalid' };
        }
        const content = JSON.parse(
            new TextDecoder().decode(plain),
        ) as IPrivateContent;
        if (typeof content?.body !== 'string') return { failure: 'invalid' };
        return { content };
    } catch {
        return { failure: 'invalid' };
    }
}
