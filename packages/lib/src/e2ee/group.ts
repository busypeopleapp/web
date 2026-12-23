import {
    equalBytes,
    fromBase64,
    toBase64,
    uuidToBytes,
} from '@busypeople/lib/e2ee/bytes';
import { cipherSuite, type IKeyPackage } from '@busypeople/lib/e2ee/device';
import {
    type ISigningKeyPair,
    readDeviceCredential,
} from '@busypeople/lib/e2ee/identity';

import {
    acceptAll,
    type ClientState,
    createCommit,
    createGroup,
    decodeGroupState,
    decodeMlsMessage,
    emptyPskIndex,
    encodeGroupState,
    encodeMlsMessage,
    joinGroup,
    type KeyPackage,
    mlsExporter,
    processMessage,
    type Proposal,
} from 'ts-mls';
import type { ClientConfig } from 'ts-mls/clientConfig.js';
import { defaultClientConfig } from 'ts-mls/clientConfig.js';
import { makeKeyPackageRef } from 'ts-mls/keyPackage.js';

/** The exporter label of a chat's per-epoch read key (decision 1a). */
const READ_KEY_LABEL = 'busypeople chat read key';

/**
 * Every leaf must carry a device credential whose key is the one that signs
 * the leaf: a leaf names exactly one device of one user.
 */
const clientConfig: ClientConfig = {
    ...defaultClientConfig,
    authService: {
        validateCredential: (credential, signaturePublicKey) =>
            Promise.resolve(
                credential.credentialType === 'basic' &&
                    equalBytes(
                        readDeviceCredential(credential.identity)
                            ?.devicePublicKey ?? new Uint8Array(),
                        signaturePublicKey,
                    ),
            ),
    },
};

/** A chat's MLS group, as this device holds it. */
export type GroupState = ClientState;

/** A device in a chat's group: its leaf, its user and its MLS key. */
export interface IGroupMember {
    deviceKey: Uint8Array;
    leaf: number;
    userId: string;
}

/** What a device knows of an epoch: its read key and who was in it. */
export interface IEpoch {
    key: Uint8Array;
    members: { deviceKey: Uint8Array; userId: string }[];
}

/** The devices in a group, from its ratchet tree. */
export function groupMembers(state: ClientState): IGroupMember[] {
    const members: IGroupMember[] = [];
    state.ratchetTree.forEach((node, index) => {
        if (node?.nodeType !== 'leaf') return;
        const { credential } = node.leaf;
        if (credential.credentialType !== 'basic') return;
        const read = readDeviceCredential(credential.identity);
        if (!read) return;
        members.push({
            deviceKey: read.devicePublicKey,
            leaf: index / 2,
            userId: read.userId,
        });
    });
    return members;
}

/** The group's current epoch, as the server counts them. */
export function groupEpoch(state: ClientState): number {
    return Number(state.groupContext.epoch);
}

/** The read key and members of the group's current epoch. */
export async function currentEpoch(state: ClientState): Promise<IEpoch> {
    const cs = await cipherSuite();
    const key = await mlsExporter(
        state.keySchedule.exporterSecret,
        READ_KEY_LABEL,
        state.groupContext.groupId,
        32,
        cs,
    );
    return {
        key,
        members: groupMembers(state).map(({ deviceKey, userId }) => ({
            deviceKey,
            userId,
        })),
    };
}

/**
 * A new group for a chat, with this device alone in it, at epoch 0 (the
 * creator's device makes it; the first commit adds everyone else).
 */
export async function newGroup(
    chatId: string,
    own: IKeyPackage,
): Promise<ClientState> {
    const cs = await cipherSuite();
    return createGroup(
        uuidToBytes(chatId),
        readKeyPackage(own.encoded),
        own.private,
        [],
        cs,
        clientConfig,
    );
}

/** A key package as uploaded (base64 MLS message), decoded. */
export function readKeyPackage(encoded: string): KeyPackage {
    const message = decodeMlsMessage(fromBase64(encoded), 0)?.[0];
    if (message?.wireformat !== 'mls_key_package') {
        throw new Error('not a key package');
    }
    return message.keyPackage;
}

/** The device a key package is for: its user and MLS key. */
export function keyPackageDevice(
    keyPackage: KeyPackage,
): { deviceKey: Uint8Array; userId: string } | null {
    const { credential, signaturePublicKey } = keyPackage.leafNode;
    if (credential.credentialType !== 'basic') return null;
    const read = readDeviceCredential(credential.identity);
    if (!read || !equalBytes(read.devicePublicKey, signaturePublicKey)) {
        return null;
    }
    return { deviceKey: read.devicePublicKey, userId: read.userId };
}

/** A commit made by this device, ready to post. */
export interface ICommit {
    /** The MLS commit message, base64. */
    commit: string;
    /** The epoch the commit was made at (the server's current one). */
    epoch: number;
    /** The group once the commit is accepted. */
    state: ClientState;
    /** The welcome for the devices added, base64 (the same for each). */
    welcome?: string;
}

/**
 * Adds and removes devices in one commit. The ratchet tree goes in the
 * welcome, so new devices need nothing else.
 */
export async function commitMembers(
    state: ClientState,
    changes: { add: KeyPackage[]; remove: number[] },
): Promise<ICommit> {
    const cs = await cipherSuite();
    const proposals: Proposal[] = [
        ...changes.remove.map((removed): Proposal => ({
            proposalType: 'remove',
            remove: { removed },
        })),
        ...changes.add.map((keyPackage): Proposal => ({
            add: { keyPackage },
            proposalType: 'add',
        })),
    ];
    const result = await createCommit(
        { cipherSuite: cs, state },
        { extraProposals: proposals, ratchetTreeExtension: true },
    );
    return {
        commit: toBase64(encodeMlsMessage(result.commit)),
        epoch: groupEpoch(state),
        state: result.newState,
        welcome: result.welcome
            ? toBase64(
                  encodeMlsMessage({
                      version: 'mls10',
                      welcome: result.welcome,
                      wireformat: 'mls_welcome',
                  }),
              )
            : undefined,
    };
}

/**
 * Applies a commit someone else made; throws if it doesn't fit, or if it
 * removes this device: there is no group for it any more.
 */
export async function applyCommit(
    state: ClientState,
    commit: string,
): Promise<ClientState> {
    const cs = await cipherSuite();
    const message = decodeMlsMessage(fromBase64(commit), 0)?.[0];
    if (
        message?.wireformat !== 'mls_private_message' &&
        message?.wireformat !== 'mls_public_message'
    ) {
        throw new Error('not a commit');
    }
    const result = await processMessage(
        message,
        state,
        emptyPskIndex,
        acceptAll,
        cs,
    );
    if (result.kind !== 'newState') throw new Error('not a commit');
    // The library doesn't throw: it gives a state nothing can be done with.
    if (result.newState.groupActiveState.kind === 'removedFromGroup') {
        throw new Error('removed from the group');
    }
    return result.newState;
}

/**
 * Joins a group from a welcome, with whichever of this device's key
 * packages it was made for: tries them, newest first. Returns the group and
 * the key package used (to forget it, unless it is the last resort).
 */
export async function joinFromWelcome<P extends IKeyPackage>(
    welcome: string,
    packages: P[],
): Promise<{ state: ClientState; used: P }> {
    const cs = await cipherSuite();
    const message = decodeMlsMessage(fromBase64(welcome), 0)?.[0];
    if (message?.wireformat !== 'mls_welcome') {
        throw new Error('not a welcome');
    }
    const wanted = new Set(
        message.welcome.secrets.map((s) => toBase64(s.newMember)),
    );
    for (const own of [...packages].reverse()) {
        const keyPackage = readKeyPackage(own.encoded);
        const ref = toBase64(await keyPackageRef(keyPackage));
        if (!wanted.has(ref)) continue;
        const state = await joinGroup(
            message.welcome,
            keyPackage,
            own.private,
            emptyPskIndex,
            cs,
            undefined,
            undefined,
            clientConfig,
        );
        return { state, used: own };
    }
    throw new Error('no key package for this welcome');
}

async function keyPackageRef(keyPackage: KeyPackage): Promise<Uint8Array> {
    const cs = await cipherSuite();
    return makeKeyPackageRef(keyPackage, cs.hash);
}

/** A group's state as bytes, to keep (encrypted) between sessions. */
export function encodeGroup(state: ClientState): Uint8Array {
    return encodeGroupState(state);
}

export function decodeGroup(bytes: Uint8Array): ClientState {
    const decoded = decodeGroupState(bytes, 0)?.[0];
    if (!decoded) throw new Error('not a group state');
    return { ...decoded, clientConfig };
}

/** Whether a device key is this device's own leaf in the group. */
export function ownLeaf(
    state: ClientState,
    device: ISigningKeyPair,
): IGroupMember | undefined {
    return groupMembers(state).find((m) =>
        equalBytes(m.deviceKey, device.publicKey),
    );
}
