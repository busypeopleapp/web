import { fromBase64, toBase64Url } from '@busypeople/lib/e2ee/bytes';

/**
 * Shared test vectors of the end-to-end encryption: what one client (web,
 * server's Go `pkg/e2ee`) made, for every other to verify or open. See
 * `README.md` next to this file. All bytes are base64url without padding
 * (`B64`); every vector carries the inputs its check needs, so the random
 * keys and nonces of its making don't matter.
 */

/** The format's version: a reader refuses another. */
export const VECTORS_FORMAT = 1;

/** The MLS cipher suite every vector's group uses. */
export const VECTORS_SUITE = 'MLS_128_DHKEMX25519_AES128GCM_SHA256_Ed25519';

/** Bytes, base64url without padding. */
export type B64 = string;

/** A device in an MLS group, in leaf order. */
export interface IVectorMember {
    device_key: B64;
    /** Its leaf index in the ratchet tree. */
    leaf: number;
    user_id: string;
}

/** A device's credential, signed by its user's signing key. */
export interface ICredentialVector {
    /** `BP-MLS-1` (8 bytes), the user id (16 bytes), the device key (32). */
    credential: B64;
    /** The device's MLS signature public key (Ed25519). */
    device_key: B64;
    kind: 'credential';
    name: string;
    /** The user's signature of `credential` (Ed25519, 64 bytes). */
    signature: B64;
    /** The user's signing public key (Ed25519). */
    signing_key: B64;
    /** The user's signing secret key (32-byte Ed25519 seed). */
    signing_key_secret: B64;
    user_id: string;
}

/** A key package, as a device uploads it. */
export interface IKeyPackageVector {
    device_key: B64;
    /** The device's MLS signature secret key (32-byte Ed25519 seed). */
    device_key_secret: B64;
    /** The MLS message (`mls_key_package` wire format). */
    key_package: B64;
    kind: 'key_package';
    name: string;
    user_id: string;
}

/** A key package's private part: what rebuilds its device. */
export interface IVectorPrivateKeyPackage {
    /** HPKE private key of the leaf (go-mls `EncryptionKey`). */
    hpke_private_key: B64;
    /** HPKE private key of the init key (go-mls `InitKey`). */
    init_private_key: B64;
    /** Signature private key (go-mls `SignatureKey`). */
    signature_private_key: B64;
}

/**
 * A device joining a group from a welcome, then applying `commits` in
 * order (none for a `welcome` vector): the group it ends in.
 */
export interface IGroupVector {
    /** The commits applied after joining, in order (MLS messages). */
    commits: B64[];
    /** The group's epoch at the end. */
    epoch: number;
    /** The group id: the chat id's 16 bytes. */
    group_id: B64;
    /** The joining device's key package (MLS message). */
    key_package: B64;
    kind: 'commit' | 'welcome';
    /** The group's devices at the end, in leaf order. */
    members: IVectorMember[];
    name: string;
    private_key_package: IVectorPrivateKeyPackage;
    /**
     * The read key at the end: the MLS exporter, label
     * `busypeople chat read key`, context the group id, 32 bytes.
     */
    read_key: B64;
    /** The welcome (MLS message). */
    welcome: B64;
}

/** A private chat message, sealed (see `envelope.ts`). */
export interface ISealedMessageVector {
    /** Bound: the chat's id. */
    chat_id: string;
    /** The message's content, as its JSON. */
    content: unknown;
    /** Bound: the group's epoch (its generation is not bound). */
    epoch: number;
    kind: 'sealed_message';
    /** Bound: the message's id. */
    message_id: string;
    name: string;
    /** The epoch's read key (AES-256-GCM). */
    read_key: B64;
    /** The sealed message: what the server stores. */
    sealed: B64;
    /** The sending device's MLS signature public key. */
    sender_device_key: B64;
    /** The sender's user id (checked against the epoch's members). */
    sender_user_id: string;
}

/** A file of a private chat, encrypted with its own key. */
export interface ISealedFileVector {
    /** The file's key (AES-256-GCM). */
    file_key: B64;
    kind: 'sealed_file';
    name: string;
    plaintext: B64;
    /** The nonce (12 bytes), then the ciphertext and its tag. */
    sealed: B64;
}

/** A backup chunk, and the backup key wrapped both ways. */
export interface IBackupChunkVector {
    /** The master password's argon2id settings. */
    argon2id: {
        iterations: number;
        memory_kib: number;
        parallelism: number;
        salt: B64;
    };
    backup_key: B64;
    /** The backup key wrapped with `password_key`. */
    backup_key_by_password: B64;
    /** The backup key wrapped with `recovery_key`. */
    backup_key_by_recovery: B64;
    /** The sealed chunk. */
    chunk: B64;
    /**
     * The chunk's entries, as the JSON sealed in it: bytes as
     * `{"$b": "<standard base64>"}`.
     */
    entries: unknown;
    kind: 'backup_chunk';
    name: string;
    password: string;
    /** The key argon2id derives from `password` (32 bytes). */
    password_key: B64;
    /** The settings as the server stores them (JSON `{m, p, salt, t}`). */
    password_params: B64;
    recovery_key: B64;
    /** The recovery key as the user keeps it. */
    recovery_text: string;
}

/** A device link: the new device's code, and what is sealed to it. */
export interface ILinkPayloadVector {
    /** The code the new device shows (text form). */
    code: string;
    /** The 12 digits both devices show, without spaces. */
    fingerprint: string;
    kind: 'link_payload';
    link_id: string;
    /** The link's X25519 public key. */
    link_key: B64;
    /** The link's X25519 secret key. */
    link_key_secret: B64;
    name: string;
    /** What the existing device sends (the user's signing secret key). */
    payload: B64;
    /** The payload sealed to the link. */
    sealed: B64;
}

/** The safety code two users compare. */
export interface ISafetyCodeVector {
    /** 60 digits. */
    code: string;
    key_a: B64;
    key_b: B64;
    kind: 'safety_code';
    name: string;
    user_a: string;
    user_b: string;
}

export type Vector =
    | IBackupChunkVector
    | ICredentialVector
    | IGroupVector
    | IKeyPackageVector
    | ILinkPayloadVector
    | ISafetyCodeVector
    | ISealedFileVector
    | ISealedMessageVector;

/** A file of vectors (`web.json`, `go.json`). */
export interface IVectorFile {
    format: typeof VECTORS_FORMAT;
    /** Who made it: `web@<version>`, `server@<version>`. */
    generator: string;
    suite: typeof VECTORS_SUITE;
    vectors: Vector[];
}

/** Bytes as a vector writes them. */
export const b64 = (bytes: Uint8Array): B64 => toBase64Url(bytes);

/** A vector's bytes back. */
export const unb64 = (text: B64): Uint8Array => fromBase64(text);
