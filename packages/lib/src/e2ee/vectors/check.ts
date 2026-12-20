import {
    decodePasswordParams,
    openChunk,
    passwordKey,
    readRecoveryKey,
    unwrapBackupKey,
} from '@busypeople/lib/e2ee/backup';
import { equalBytes, toBase64 } from '@busypeople/lib/e2ee/bytes';
import { newKeyPackages } from '@busypeople/lib/e2ee/device';
import { openMessage } from '@busypeople/lib/e2ee/envelope';
import { decryptFile } from '@busypeople/lib/e2ee/files';
import {
    applyCommit,
    commitMembers,
    currentEpoch,
    groupEpoch,
    groupMembers,
    joinFromWelcome,
    keyPackageDevice,
    newGroup,
    readKeyPackage,
} from '@busypeople/lib/e2ee/group';
import {
    deviceCredential,
    isDeviceTrusted,
    newSigningKeyPair,
    readDeviceCredential,
    signingKeyPairOf,
    verify,
} from '@busypeople/lib/e2ee/identity';
import {
    linkFingerprint,
    openFromLink,
    readLinkCode,
} from '@busypeople/lib/e2ee/link';
import { safetyCode } from '@busypeople/lib/e2ee/safety';
import {
    type B64,
    b64,
    type IBackupChunkVector,
    type ICredentialVector,
    type IGroupVector,
    type IKeyPackageVector,
    type ILinkPayloadVector,
    type ISafetyCodeVector,
    type ISealedFileVector,
    type ISealedMessageVector,
    type IVectorFile,
    unb64,
    type Vector,
    VECTORS_FORMAT,
    VECTORS_SUITE,
} from '@busypeople/lib/e2ee/vectors/format';
import { toWireEntries } from '@busypeople/lib/e2ee/vectors/wire';

/** Fails a check, naming what differs. */
function fail(what: string): never {
    throw new Error(what);
}

function same(what: string, actual: Uint8Array, expected: B64) {
    if (!equalBytes(actual, unb64(expected))) {
        fail(`${what}: got ${b64(actual)}, expected ${expected}`);
    }
}

function equal<T>(what: string, actual: T, expected: T) {
    if (actual !== expected) {
        fail(`${what}: got ${String(actual)}, expected ${String(expected)}`);
    }
}

/** JSON with its object keys sorted: equal values, equal text. */
function canonical(value: unknown): string {
    return JSON.stringify(value, (_, v: unknown) =>
        v && typeof v === 'object' && !Array.isArray(v)
            ? Object.fromEntries(
                  Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)),
              )
            : v,
    );
}

function checkCredential(v: ICredentialVector) {
    const credential = unb64(v.credential);
    same(
        'credential',
        deviceCredential(v.user_id, unb64(v.device_key)),
        v.credential,
    );
    const read = readDeviceCredential(credential);
    if (!read) fail('credential unreadable');
    equal('credential user', read.userId, v.user_id);
    same('credential device key', read.devicePublicKey, v.device_key);
    same(
        'signing key of its secret',
        signingKeyPairOf(unb64(v.signing_key_secret)).publicKey,
        v.signing_key,
    );
    if (!verify(unb64(v.signature), credential, unb64(v.signing_key))) {
        fail('signature does not verify');
    }
    const device = {
        credential: toBase64(credential),
        signature: toBase64(unb64(v.signature)),
        user: v.user_id,
    };
    if (!isDeviceTrusted(device, unb64(v.signing_key))) {
        fail('device not trusted');
    }
    if (
        isDeviceTrusted(
            { ...device, user: crypto.randomUUID() },
            unb64(v.signing_key),
        )
    ) {
        fail('device trusted for another user');
    }
}

/** It reads as its device's, and a group made here takes it. */
async function checkKeyPackage(v: IKeyPackageVector) {
    const keyPackage = readKeyPackage(v.key_package);
    const device = keyPackageDevice(keyPackage);
    if (!device) fail('key package names no device');
    equal('key package user', device.userId, v.user_id);
    same('key package device key', device.deviceKey, v.device_key);
    same(
        'device key of its secret',
        signingKeyPairOf(unb64(v.device_key_secret)).publicKey,
        v.device_key,
    );
    const ownUser = crypto.randomUUID();
    const [own] = await newKeyPackages(ownUser, newSigningKeyPair(), 1);
    const group = await newGroup(crypto.randomUUID(), own);
    const { state } = await commitMembers(group, {
        add: [keyPackage],
        remove: [],
    });
    if (!groupMembers(state).some((m) => m.userId === v.user_id)) {
        fail('a group did not add it');
    }
}

/** Joins from the welcome, applies the commits: the group it ends in. */
async function checkGroup(v: IGroupVector) {
    const own = {
        encoded: v.key_package,
        private: {
            hpkePrivateKey: unb64(v.private_key_package.hpke_private_key),
            initPrivateKey: unb64(v.private_key_package.init_private_key),
            signaturePrivateKey: unb64(
                v.private_key_package.signature_private_key,
            ),
        },
    };
    let { state } = await joinFromWelcome(v.welcome, [own]);
    for (const commit of v.commits) {
        state = await applyCommit(state, commit);
    }
    same('group id', state.groupContext.groupId, v.group_id);
    equal('epoch', groupEpoch(state), v.epoch);
    equal(
        'members',
        canonical(
            groupMembers(state).map((m) => ({
                device_key: b64(m.deviceKey),
                leaf: m.leaf,
                user_id: m.userId,
            })),
        ),
        canonical(v.members),
    );
    same('read key', (await currentEpoch(state)).key, v.read_key);
}

/** Opens to its content, and only where it was sealed. */
function checkSealedMessage(v: ISealedMessageVector) {
    const place = {
        chatId: v.chat_id,
        epoch: v.epoch,
        messageId: v.message_id,
        senderId: v.sender_user_id,
    };
    const epoch = {
        key: unb64(v.read_key),
        members: [
            {
                deviceKey: unb64(v.sender_device_key),
                userId: v.sender_user_id,
            },
        ],
    };
    const opened = openMessage(place, epoch, v.sealed);
    if (!('content' in opened)) fail(`not opened: ${opened.failure}`);
    equal('content', canonical(opened.content), canonical(v.content));
    for (const [what, moved] of [
        ['another message', { ...place, messageId: crypto.randomUUID() }],
        ['another chat', { ...place, chatId: crypto.randomUUID() }],
        ['another epoch', { ...place, epoch: v.epoch + 1 }],
    ] as const) {
        if ('content' in openMessage(moved, epoch, v.sealed)) {
            fail(`opened in ${what}`);
        }
    }
}

function checkSealedFile(v: ISealedFileVector) {
    same(
        'plaintext',
        decryptFile(unb64(v.sealed), toBase64(unb64(v.file_key))),
        v.plaintext,
    );
}

/** The backup key from both wraps, then the chunk's entries. */
async function checkBackupChunk(v: IBackupChunkVector) {
    const recovery = readRecoveryKey(v.recovery_text);
    if (!recovery) fail('recovery text unreadable');
    same('recovery key of its text', recovery, v.recovery_key);
    same(
        'backup key by recovery',
        unwrapBackupKey(toBase64(unb64(v.backup_key_by_recovery)), recovery),
        v.backup_key,
    );
    const params = decodePasswordParams(toBase64(unb64(v.password_params)));
    equal(
        'password params',
        canonical(params),
        canonical({
            m: v.argon2id.memory_kib,
            p: v.argon2id.parallelism,
            salt: toBase64(unb64(v.argon2id.salt)),
            t: v.argon2id.iterations,
        }),
    );
    const key = await passwordKey(v.password, params);
    same('password key', key, v.password_key);
    same(
        'backup key by password',
        unwrapBackupKey(toBase64(unb64(v.backup_key_by_password)), key),
        v.backup_key,
    );
    const entries = openChunk(unb64(v.backup_key), toBase64(unb64(v.chunk)));
    equal('entries', canonical(toWireEntries(entries)), canonical(v.entries));
}

function checkLinkPayload(v: ILinkPayloadVector) {
    const read = readLinkCode(v.code);
    if (!read) fail('link code unreadable');
    equal('link id', read.linkId, v.link_id);
    same('link key', read.publicKey, v.link_key);
    equal(
        'fingerprint',
        linkFingerprint(unb64(v.link_key)).replace(/\s/g, ''),
        v.fingerprint,
    );
    same(
        'payload',
        openFromLink(unb64(v.sealed), {
            publicKey: unb64(v.link_key),
            secretKey: unb64(v.link_key_secret),
        }),
        v.payload,
    );
}

function checkSafetyCode(v: ISafetyCodeVector) {
    equal(
        'code',
        safetyCode(v.user_a, unb64(v.key_a), v.user_b, unb64(v.key_b)),
        v.code,
    );
    equal(
        'code, the users the other way',
        safetyCode(v.user_b, unb64(v.key_b), v.user_a, unb64(v.key_a)),
        v.code,
    );
}

/** Checks one vector; throws, saying what differs, when it fails. */
export async function checkVector(v: Vector): Promise<void> {
    switch (v.kind) {
        case 'backup_chunk':
            return checkBackupChunk(v);
        case 'commit':
        case 'welcome':
            return checkGroup(v);
        case 'credential':
            return checkCredential(v);
        case 'key_package':
            return checkKeyPackage(v);
        case 'link_payload':
            return checkLinkPayload(v);
        case 'safety_code':
            return checkSafetyCode(v);
        case 'sealed_file':
            return checkSealedFile(v);
        case 'sealed_message':
            return checkSealedMessage(v);
        default:
            fail(`unknown kind ${(v as { kind: string }).kind}`);
    }
}

/**
 * Reads a vector file: its format, suite and names (unique) checked;
 * throws otherwise.
 *
 * @param text - The file's JSON.
 */
export function readVectorFile(text: string): IVectorFile {
    const file = JSON.parse(text) as IVectorFile;
    equal('format', file.format, VECTORS_FORMAT);
    equal('suite', file.suite, VECTORS_SUITE);
    if (!Array.isArray(file.vectors) || !file.vectors.length) {
        fail('no vectors');
    }
    const names = new Set<string>();
    for (const v of file.vectors) {
        if (!v.name || names.has(v.name)) fail(`name not unique: ${v.name}`);
        names.add(v.name);
    }
    return file;
}
