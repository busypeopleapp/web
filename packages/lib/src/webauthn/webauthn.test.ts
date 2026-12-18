import {
    createCredential,
    getAssertion,
    isKeyAlreadyAddedError,
    isWebAuthnSupported,
} from '@busypeople/lib/webauthn/ceremony';
import {
    credentialToJSON,
    fromBase64URL,
    parseCreationOptions,
    parseRequestOptions,
    toBase64URL,
} from '@busypeople/lib/webauthn/json';

import { afterEach, describe, it, vi } from 'vitest';

const bytes = (...values: number[]) => new Uint8Array(values).buffer;

// A credential as an older browser gives it: no toJSON().
function legacyAttestation(): Credential {
    return {
        authenticatorAttachment: 'cross-platform',
        getClientExtensionResults: () => ({ credProps: { rk: false } }),
        id: 'AQID',
        rawId: bytes(1, 2, 3),
        response: {
            attestationObject: bytes(4, 5),
            clientDataJSON: bytes(6),
            getAuthenticatorData: () => bytes(7),
            getPublicKey: () => bytes(8),
            getPublicKeyAlgorithm: () => -7,
            getTransports: () => ['usb'],
        },
        type: 'public-key',
    } as unknown as Credential;
}

function legacyAssertion(): Credential {
    return {
        authenticatorAttachment: null,
        getClientExtensionResults: () => ({}),
        id: 'AQID',
        rawId: bytes(1, 2, 3),
        response: {
            authenticatorData: bytes(9),
            clientDataJSON: bytes(10),
            signature: bytes(11, 12),
            userHandle: null,
        },
        type: 'public-key',
    } as unknown as Credential;
}

const creationJSON = {
    challenge: 'AAEC_-8',
    excludeCredentials: [{ id: 'AQID', type: 'public-key' }],
    pubKeyCredParams: [{ alg: -7, type: 'public-key' }],
    rp: { id: 'busypeople.app', name: 'BusyPeople' },
    user: { displayName: 'Jo', id: 'qrs', name: 'jo@example.com' },
};

const requestJSON = {
    allowCredentials: [{ id: 'AQID', type: 'public-key' }],
    challenge: 'AAEC_-8',
    rpId: 'busypeople.app',
};

// A DOMException-like error, as the browser throws.
function domError(name: string) {
    return Object.assign(new Error(name), { name });
}

afterEach(() => {
    vi.unstubAllGlobals();
});

describe('base64url', () => {
    it('round-trips bytes, without padding', ({ expect }) => {
        const raw = bytes(0, 1, 2, 255, 239);
        const encoded = toBase64URL(raw);
        expect(encoded).toBe('AAEC_-8');
        expect(new Uint8Array(fromBase64URL(encoded))).toEqual(
            new Uint8Array(raw),
        );
        expect(toBase64URL(new Uint8Array([251, 255]))).toBe('-_8');
    });

    it('reads padded and plain base64 too', ({ expect }) => {
        expect(new Uint8Array(fromBase64URL('AAE='))).toEqual(
            new Uint8Array([0, 1]),
        );
        expect(new Uint8Array(fromBase64URL('+/8'))).toEqual(
            new Uint8Array([251, 255]),
        );
    });
});

describe('options from JSON, without the browser’s parsers', () => {
    it('decodes the creation options’ binary values', ({ expect }) => {
        const options = parseCreationOptions(creationJSON);
        expect(new Uint8Array(options.challenge as ArrayBuffer)).toEqual(
            new Uint8Array([0, 1, 2, 255, 239]),
        );
        expect(new Uint8Array(options.user.id as ArrayBuffer)).toEqual(
            new Uint8Array([170, 187]),
        );
        expect(
            new Uint8Array(options.excludeCredentials?.[0].id as ArrayBuffer),
        ).toEqual(new Uint8Array([1, 2, 3]));
        expect(options.rp).toEqual(creationJSON.rp);
    });

    it('decodes the request options’ binary values', ({ expect }) => {
        const options = parseRequestOptions(requestJSON);
        expect(
            new Uint8Array(options.allowCredentials?.[0].id as ArrayBuffer),
        ).toEqual(new Uint8Array([1, 2, 3]));
        expect(options.rpId).toBe('busypeople.app');
    });
});

describe('options from JSON, with the browser’s parsers', () => {
    it('uses them where they exist', ({ expect }) => {
        const parseCreationOptionsFromJSON = vi.fn(() => ({ native: true }));
        const parseRequestOptionsFromJSON = vi.fn(() => ({ native: true }));
        vi.stubGlobal('PublicKeyCredential', {
            parseCreationOptionsFromJSON,
            parseRequestOptionsFromJSON,
        });
        expect(parseCreationOptions(creationJSON)).toEqual({ native: true });
        expect(parseRequestOptions(requestJSON)).toEqual({ native: true });
        expect(parseCreationOptionsFromJSON).toHaveBeenCalledWith(creationJSON);
        expect(parseRequestOptionsFromJSON).toHaveBeenCalledWith(requestJSON);
    });
});

describe('credentialToJSON()', () => {
    it('uses the credential’s own toJSON()', ({ expect }) => {
        const own = { id: 'own' };
        expect(credentialToJSON({ toJSON: () => own } as never)).toBe(own);
    });

    it('builds an attestation’s JSON form', ({ expect }) => {
        expect(credentialToJSON(legacyAttestation())).toEqual({
            authenticatorAttachment: 'cross-platform',
            clientExtensionResults: { credProps: { rk: false } },
            id: 'AQID',
            rawId: 'AQID',
            response: {
                attestationObject: 'BAU',
                authenticatorData: 'Bw',
                clientDataJSON: 'Bg',
                publicKey: 'CA',
                publicKeyAlgorithm: -7,
                transports: ['usb'],
            },
            type: 'public-key',
        });
    });

    it('builds an assertion’s JSON form', ({ expect }) => {
        expect(credentialToJSON(legacyAssertion())).toEqual({
            authenticatorAttachment: undefined,
            clientExtensionResults: {},
            id: 'AQID',
            rawId: 'AQID',
            response: {
                authenticatorData: 'CQ',
                clientDataJSON: 'Cg',
                signature: 'Cww',
            },
            type: 'public-key',
        });
    });
});

describe('ceremonies', () => {
    it('creates a credential, in its JSON form', async ({ expect }) => {
        const create = vi.fn().mockResolvedValue(legacyAttestation());
        vi.stubGlobal('navigator', { credentials: { create } });
        const credential = await createCredential(creationJSON);
        expect(credential?.rawId).toBe('AQID');
        const { publicKey } = create.mock.calls[0][0] as {
            publicKey: PublicKeyCredentialCreationOptions;
        };
        expect(publicKey.challenge).toBeInstanceOf(ArrayBuffer);
    });

    it('gets an assertion, in its JSON form', async ({ expect }) => {
        const get = vi.fn().mockResolvedValue(legacyAssertion());
        vi.stubGlobal('navigator', { credentials: { get } });
        const assertion = await getAssertion(requestJSON);
        expect((assertion?.response as { signature: string }).signature).toBe(
            'Cww',
        );
    });

    it('answers null when the person cancels', async ({ expect }) => {
        vi.stubGlobal('navigator', {
            credentials: {
                create: vi.fn().mockRejectedValue(domError('NotAllowedError')),
                get: vi.fn().mockRejectedValue(domError('AbortError')),
            },
        });
        await expect(createCredential(creationJSON)).resolves.toBeNull();
        await expect(getAssertion(requestJSON)).resolves.toBeNull();
    });

    it('throws other errors, a key already added among them', async ({
        expect,
    }) => {
        const already = domError('InvalidStateError');
        vi.stubGlobal('navigator', {
            credentials: { create: vi.fn().mockRejectedValue(already) },
        });
        await expect(createCredential(creationJSON)).rejects.toBe(already);
        expect(isKeyAlreadyAddedError(already)).toBe(true);
        expect(isKeyAlreadyAddedError(domError('NotAllowedError'))).toBe(false);
    });

    it('tells whether the browser supports it', ({ expect }) => {
        expect(isWebAuthnSupported()).toBe(false);
        vi.stubGlobal('window', { PublicKeyCredential: {} });
        vi.stubGlobal('navigator', {
            credentials: { create: vi.fn(), get: vi.fn() },
        });
        expect(isWebAuthnSupported()).toBe(true);
    });
});
