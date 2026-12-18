import {
    credentialToJSON,
    type JSONObject,
    parseCreationOptions,
    parseRequestOptions,
} from '@busypeople/lib/webauthn/json';

/**
 * Whether this browser can use security keys and passkeys.
 */
export function isWebAuthnSupported(): boolean {
    return (
        typeof window !== 'undefined' &&
        typeof window.PublicKeyCredential !== 'undefined' &&
        typeof navigator.credentials?.create === 'function' &&
        typeof navigator.credentials.get === 'function'
    );
}

// The person closed the browser's dialog, or it timed out: nothing to say.
function cancelled(err: unknown): boolean {
    const name = (err as { name?: string } | null)?.name;
    return name === 'NotAllowedError' || name === 'AbortError';
}

/**
 * Whether the browser refused to create a key because this one is already
 * added (its credential is among the options' `excludeCredentials`).
 *
 * @param err - What `createCredential` threw.
 */
export function isKeyAlreadyAddedError(err: unknown): boolean {
    return (err as { name?: string } | null)?.name === 'InvalidStateError';
}

/**
 * Asks the browser to create a credential on a security key or passkey,
 * for the options of an enrollment (W3C JSON form).
 *
 * @param options - The `publicKey` object, base64url.
 * @param signal  - Aborts the browser's dialog.
 * @returns The credential in its JSON form, or `null` when the person
 * cancelled (`NotAllowedError`). Other errors are thrown.
 */
export async function createCredential(
    options: JSONObject,
    signal?: AbortSignal,
): Promise<JSONObject | null> {
    try {
        const credential = await navigator.credentials.create({
            publicKey: parseCreationOptions(options),
            signal,
        });
        return credential ? credentialToJSON(credential) : null;
    } catch (err) {
        if (cancelled(err)) return null;
        throw err;
    }
}

/**
 * Asks the browser to sign a challenge with one of the user's security
 * keys or passkeys (W3C JSON form).
 *
 * @param options - The `publicKey` object, base64url.
 * @param signal  - Aborts the browser's dialog.
 * @returns The assertion in its JSON form, or `null` when the person
 * cancelled (`NotAllowedError`). Other errors are thrown.
 */
export async function getAssertion(
    options: JSONObject,
    signal?: AbortSignal,
): Promise<JSONObject | null> {
    try {
        const credential = await navigator.credentials.get({
            publicKey: parseRequestOptions(options),
            signal,
        });
        return credential ? credentialToJSON(credential) : null;
    } catch (err) {
        if (cancelled(err)) return null;
        throw err;
    }
}
