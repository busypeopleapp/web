import React from 'react';

import type { IDeviceSecrets } from '@busypeople/lib/e2ee/secrets';
import defaultValue from '@busypeople/ui/hooks/e2ee/default';

/**
 * Where this browser stands with end-to-end encryption:
 * - `none`: the user has no identity yet (set one up);
 * - `link`: they have one, but this browser doesn't hold it (link it from
 *   another device, or start over);
 * - `revoked`: this browser holds it, but its device was revoked;
 * - `ready`: this browser is one of their devices;
 * - `unsupported`: the browser lacks WebCrypto or IndexedDB.
 */
export type E2EEStatus =
    'error' | 'link' | 'loading' | 'none' | 'ready' | 'revoked' | 'unsupported';

/** A device of the user, as the server lists it, checked. */
export interface IE2EEDevice {
    createdAt: string;
    /** This browser. */
    current: boolean;
    id: string;
    name: string;
    /** Signed by the user's signing key: really theirs. */
    trusted: boolean;
}

/** A new device waiting for an existing one to send it the signing key. */
export interface ILinkSession {
    /** Stops waiting. */
    cancel: () => void;
    /** The code to show (as a QR code and text). */
    code: string;
    /** Settles once linked, or rejects (expired, refused, cancelled). */
    done: Promise<void>;
    expiresAt: string;
    /** To compare with what the existing device shows. */
    fingerprint: string;
}

/** A link read on an existing device, before sending the signing key. */
export interface ILinkRequest {
    /** To compare with what the new device shows. */
    fingerprint: string;
    /** Sends the signing key, encrypted to the new device. */
    send: () => Promise<void>;
}

export interface IE2EEValue {
    /**
     * Registers this browser with an identity restored from a backup
     * (checked against the server's): the new device's id.
     */
    adopt: (
        identity: { secretKey: Uint8Array; version: number },
        name: string,
    ) => Promise<string>;
    /** This browser's device, once registered. */
    deviceId?: string;
    /** The user's devices, checked; empty without an identity. */
    devices: IE2EEDevice[];
    /** This device's secrets (for private chats). */
    getSecrets: () => Promise<IDeviceSecrets | undefined>;
    /** The identity's version (a new identity increments it). */
    identityVersion?: number;
    /** Reads a new device's link code; rejects when it isn't valid. */
    readLink: (code: string) => Promise<ILinkRequest>;
    /** Reads the state again. */
    refresh: () => void;
    /** Registers this browser again (its device was revoked). */
    registerAgain: (name: string) => Promise<void>;
    /**
     * Reads the identity again (as on `e2ee.updated`): its devices only,
     * without a loading state, while it's still this browser's.
     */
    reloadDevices: () => Promise<void>;
    /** Starts over: a new identity, every device revoked. */
    reset: (name: string) => Promise<void>;
    /** Revokes one of the user's devices. */
    revoke: (deviceId: string) => Promise<void>;
    /** Creates the user's identity, this browser its first device. */
    setUp: (name: string) => Promise<void>;
    /** Links this browser to the user's identity, through another device. */
    startLink: (name: string) => Promise<ILinkSession>;
    status: E2EEStatus;
}

const E2EEContext = React.createContext<IE2EEValue>(defaultValue);
E2EEContext.displayName = '@busypeople/ui/e2ee';

export default E2EEContext;
