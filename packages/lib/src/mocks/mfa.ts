import type { ResterrorsErrorTypeEnum } from '@busypeople/server/client/api';

/**
 * Fakes for second factor stories and tests: a refusal of the API, the
 * WebAuthn options the server sends, and `navigator.credentials` answering
 * as a security key would.
 */

/**
 * A refusal as the API client throws it.
 *
 * @param type   - The error type.
 * @param status - The HTTP status.
 * @param data   - Its structured values (`attempts_left`…).
 */
export function mfaRefusal(
    type: `${ResterrorsErrorTypeEnum}`,
    status: number,
    data?: Record<string, unknown>,
) {
    return Object.assign(new Error(type), {
        response: { data: { data, message: type, type }, status },
    });
}

/** Creation options, as POST /users/me/mfa/webauthn/options gives them. */
export const MOCK_CREATION_OPTIONS = {
    challenge: 'AAECAwQFBgcICQoLDA0ODw',
    pubKeyCredParams: [{ alg: -7, type: 'public-key' }],
    rp: { id: 'localhost', name: 'BusyPeople' },
    user: { displayName: 'Jo Doe', id: 'dXNlci0x', name: 'jo@example.com' },
};

/** Request options, as a challenge's `webauthn` gives them. */
export const MOCK_REQUEST_OPTIONS = {
    allowCredentials: [{ id: 'a2V5LTE', type: 'public-key' }],
    challenge: 'AAECAwQFBgcICQoLDA0ODw',
    rpId: 'localhost',
};

/** A credential the browser made or used, already in its JSON form. */
export function mockCredential(kind: 'assertion' | 'attestation') {
    const json = {
        id: 'a2V5LTE',
        rawId: 'a2V5LTE',
        response:
            kind === 'attestation'
                ? { attestationObject: 'AA', clientDataJSON: 'AA' }
                : {
                      authenticatorData: 'AA',
                      clientDataJSON: 'AA',
                      signature: 'AA',
                  },
        type: 'public-key',
    };
    return { ...json, toJSON: () => json };
}

/** A DOMException the browser throws (`NotAllowedError`…). */
export function credentialError(name: string) {
    return Object.assign(new Error(name), { name });
}

/**
 * Replaces `navigator.credentials` with these; returns how to put the
 * browser's own back.
 *
 * @param credentials - `create` and `get`, as needed.
 */
export function stubCredentials(credentials: {
    create?: (options: unknown) => Promise<unknown>;
    get?: (options: unknown) => Promise<unknown>;
}): () => void {
    Object.defineProperty(navigator, 'credentials', {
        configurable: true,
        value: {
            create: credentials.create ?? (() => Promise.resolve(null)),
            get: credentials.get ?? (() => Promise.resolve(null)),
        },
    });
    return () => {
        delete (navigator as { credentials?: unknown }).credentials;
    };
}
