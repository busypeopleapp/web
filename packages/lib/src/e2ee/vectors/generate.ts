import {
    encodePasswordParams,
    newBackupKey,
    newRecoveryKey,
    passwordKey,
    sealChunks,
    wrapBackupKey,
} from '@busypeople/lib/e2ee/backup';
import { fromBase64, toBase64, uuidToBytes } from '@busypeople/lib/e2ee/bytes';
import { type IKeyPackage, newKeyPackages } from '@busypeople/lib/e2ee/device';
import { sealMessage } from '@busypeople/lib/e2ee/envelope';
import { encryptFile } from '@busypeople/lib/e2ee/files';
import {
    applyCommit,
    commitMembers,
    currentEpoch,
    groupEpoch,
    groupMembers,
    type GroupState,
    joinFromWelcome,
    newGroup,
    readKeyPackage,
} from '@busypeople/lib/e2ee/group';
import {
    deviceCredential,
    type ISigningKeyPair,
    newSigningKeyPair,
    sign,
} from '@busypeople/lib/e2ee/identity';
import {
    linkCode,
    linkFingerprint,
    newLinkKeyPair,
    sealToLink,
} from '@busypeople/lib/e2ee/link';
import { safetyCode } from '@busypeople/lib/e2ee/safety';
import {
    b64,
    type IGroupVector,
    type IVectorFile,
    type IVectorMember,
    type Vector,
    VECTORS_FORMAT,
    VECTORS_SUITE,
} from '@busypeople/lib/e2ee/vectors/format';
import { toWireEntries } from '@busypeople/lib/e2ee/vectors/wire';

/** Cheap argon2id settings: vectors check the derivation, not its cost. */
const TEST_ARGON2ID = { m: 256, p: 1, t: 2 };

const uuid = () => crypto.randomUUID();

/** A group's devices, as a vector lists them. */
const membersOf = (state: GroupState): IVectorMember[] =>
    groupMembers(state).map((m) => ({
        device_key: b64(m.deviceKey),
        leaf: m.leaf,
        user_id: m.userId,
    }));

/** A user with a device and one key package for it. */
async function newDevice(): Promise<{
    device: ISigningKeyPair;
    keyPackage: IKeyPackage;
    userId: string;
}> {
    const userId = uuid();
    const device = newSigningKeyPair();
    const [keyPackage] = await newKeyPackages(userId, device, 1);
    return { device, keyPackage, userId };
}

function credentialVector(): Vector {
    const userId = uuid();
    const user = newSigningKeyPair();
    const device = newSigningKeyPair();
    const credential = deviceCredential(userId, device.publicKey);
    return {
        credential: b64(credential),
        device_key: b64(device.publicKey),
        kind: 'credential',
        name: 'credential/device',
        signature: b64(sign(credential, user.secretKey)),
        signing_key: b64(user.publicKey),
        signing_key_secret: b64(user.secretKey),
        user_id: userId,
    };
}

async function keyPackageVector(): Promise<Vector> {
    const { device, keyPackage, userId } = await newDevice();
    return {
        device_key: b64(device.publicKey),
        device_key_secret: b64(device.secretKey),
        key_package: b64(fromBase64(keyPackage.encoded)),
        kind: 'key_package',
        name: 'key_package/device',
        user_id: userId,
    };
}

/**
 * A chat's group made by Alice's device: Bob's joins from the welcome
 * (`welcome`), then sees Carol's added (`commit/add`) and removed
 * (`commit/remove`), as Bob's device ends in each.
 */
async function groupVectors(): Promise<Vector[]> {
    const chatId = uuid();
    const alice = await newDevice();
    const bob = await newDevice();
    const carol = await newDevice();

    const created = await newGroup(chatId, alice.keyPackage);
    const added = await commitMembers(created, {
        add: [readKeyPackage(bob.keyPackage.encoded)],
        remove: [],
    });
    const joined = await joinFromWelcome(added.welcome!, [bob.keyPackage]);

    const withCarol = await commitMembers(added.state, {
        add: [readKeyPackage(carol.keyPackage.encoded)],
        remove: [],
    });
    const bobWithCarol = await applyCommit(joined.state, withCarol.commit);

    const carolLeaf = groupMembers(withCarol.state).find(
        (m) => m.userId === carol.userId,
    )!.leaf;
    const withoutCarol = await commitMembers(withCarol.state, {
        add: [],
        remove: [carolLeaf],
    });
    const bobWithoutCarol = await applyCommit(
        bobWithCarol,
        withoutCarol.commit,
    );

    const { private: own } = bob.keyPackage;
    const base = {
        group_id: b64(uuidToBytes(chatId)),
        key_package: b64(fromBase64(bob.keyPackage.encoded)),
        private_key_package: {
            hpke_private_key: b64(own.hpkePrivateKey),
            init_private_key: b64(own.initPrivateKey),
            signature_private_key: b64(own.signaturePrivateKey),
        },
        welcome: b64(fromBase64(added.welcome!)),
    };
    const at = async (
        name: string,
        kind: IGroupVector['kind'],
        commits: string[],
        state: GroupState,
    ): Promise<IGroupVector> => ({
        ...base,
        commits: commits.map((c) => b64(fromBase64(c))),
        epoch: groupEpoch(state),
        kind,
        members: membersOf(state),
        name,
        read_key: b64((await currentEpoch(state)).key),
    });
    return [
        await at('welcome/join', 'welcome', [], joined.state),
        await at('commit/add', 'commit', [withCarol.commit], bobWithCarol),
        await at(
            'commit/remove',
            'commit',
            [withCarol.commit, withoutCarol.commit],
            bobWithoutCarol,
        ),
    ];
}

function sealedMessageVector(): Vector {
    const chatId = uuid();
    const messageId = uuid();
    const senderId = uuid();
    const device = newSigningKeyPair();
    const key = crypto.getRandomValues(new Uint8Array(32));
    const epoch = 7;
    const content = {
        body: 'Hello <@' + senderId + '>, here is the plan: **ship it** ✓',
        files: [
            {
                height: 480,
                id: uuid(),
                key: toBase64(crypto.getRandomValues(new Uint8Array(32))),
                mimeType: 'image/png',
                name: 'plan.png',
                size: 1234,
                width: 640,
            },
        ],
    };
    const sealed = sealMessage(
        { chatId, epoch, messageId },
        key,
        content,
        device,
    );
    return {
        chat_id: chatId,
        content,
        epoch,
        kind: 'sealed_message',
        message_id: messageId,
        name: 'sealed_message/with_file',
        read_key: b64(key),
        sealed: b64(fromBase64(sealed)),
        sender_device_key: b64(device.publicKey),
        sender_user_id: senderId,
    };
}

function sealedFileVector(): Vector {
    const plaintext = new TextEncoder().encode(
        'A private file, with accents: déjà vu ✓\n'.repeat(8),
    );
    const { key, sealed } = encryptFile(plaintext);
    return {
        file_key: b64(fromBase64(key)),
        kind: 'sealed_file',
        name: 'sealed_file/text',
        plaintext: b64(plaintext),
        sealed: b64(sealed),
    };
}

async function backupChunkVector(): Promise<Vector> {
    const backupKey = newBackupKey();
    const identity = newSigningKeyPair();
    const entries = [
        { secretKey: identity.secretKey, t: 'identity' as const, version: 2 },
        {
            chat: uuid(),
            epochs: {
                '1': {
                    key: crypto.getRandomValues(new Uint8Array(32)),
                    members: [
                        {
                            deviceKey: newSigningKeyPair().publicKey,
                            userId: uuid(),
                        },
                    ],
                },
                '2:3': {
                    key: crypto.getRandomValues(new Uint8Array(32)),
                    members: [
                        {
                            deviceKey: newSigningKeyPair().publicKey,
                            userId: uuid(),
                        },
                    ],
                },
            },
            t: 'epochs' as const,
        },
    ];
    const [chunk] = sealChunks(backupKey, entries);
    const recovery = newRecoveryKey();
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const params = { ...TEST_ARGON2ID, salt: toBase64(salt) };
    const password = 'correct horse battery staple ✓';
    const byPassword = await passwordKey(password, params);
    return {
        argon2id: {
            iterations: params.t,
            memory_kib: params.m,
            parallelism: params.p,
            salt: b64(salt),
        },
        backup_key: b64(backupKey),
        backup_key_by_password: b64(
            fromBase64(wrapBackupKey(backupKey, byPassword)),
        ),
        backup_key_by_recovery: b64(
            fromBase64(wrapBackupKey(backupKey, recovery.key)),
        ),
        chunk: b64(fromBase64(chunk)),
        entries: toWireEntries(entries),
        kind: 'backup_chunk',
        name: 'backup_chunk/identity_and_epochs',
        password,
        password_key: b64(byPassword),
        password_params: b64(fromBase64(encodePasswordParams(params))),
        recovery_key: b64(recovery.key),
        recovery_text: recovery.text,
    };
}

function linkPayloadVector(): Vector {
    const linkId = uuid();
    const link = newLinkKeyPair();
    const payload = newSigningKeyPair().secretKey;
    return {
        code: linkCode(linkId, link.publicKey),
        fingerprint: linkFingerprint(link.publicKey).replace(/\s/g, ''),
        kind: 'link_payload',
        link_id: linkId,
        link_key: b64(link.publicKey),
        link_key_secret: b64(link.secretKey),
        name: 'link_payload/signing_key',
        payload: b64(payload),
        sealed: b64(sealToLink(payload, link.publicKey)),
    };
}

function safetyCodeVector(): Vector {
    const userA = uuid();
    const userB = uuid();
    const keyA = newSigningKeyPair().publicKey;
    const keyB = newSigningKeyPair().publicKey;
    return {
        code: safetyCode(userA, keyA, userB, keyB),
        key_a: b64(keyA),
        key_b: b64(keyB),
        kind: 'safety_code',
        name: 'safety_code/two_users',
        user_a: userA,
        user_b: userB,
    };
}

/**
 * A new set of vectors, one or more of each kind, made by this code with
 * new random keys.
 *
 * @param version - The web's version, for `generator`.
 */
export async function generateVectors(version: string): Promise<IVectorFile> {
    return {
        format: VECTORS_FORMAT,
        generator: `web@${version}`,
        suite: VECTORS_SUITE,
        vectors: [
            credentialVector(),
            await keyPackageVector(),
            ...(await groupVectors()),
            sealedMessageVector(),
            sealedFileVector(),
            await backupChunkVector(),
            linkPayloadVector(),
            safetyCodeVector(),
        ],
    };
}
