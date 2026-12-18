/**
 * WebAuthn options and credentials in their W3C JSON form: binary values
 * as base64url strings, as the server sends and expects them. The browser's
 * own conversions (`PublicKeyCredential.parseCreationOptionsFromJSON`,
 * `parseRequestOptionsFromJSON`, `credential.toJSON()`) are used where it
 * has them; the functions below do the same work where it doesn't.
 */

/** A JSON object, as the API types the options and credentials. */
export type JSONObject = Record<string, unknown>;

/**
 * Bytes as base64url, without padding.
 *
 * @param bytes - The bytes.
 */
export function toBase64URL(bytes: ArrayBuffer | ArrayBufferView): string {
    const view =
        bytes instanceof ArrayBuffer
            ? new Uint8Array(bytes)
            : new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let binary = '';
    for (const byte of view) binary += String.fromCharCode(byte);
    return btoa(binary)
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/, '');
}

/**
 * A base64url string (padded or not, or plain base64) as bytes.
 *
 * @param value - The string.
 */
export function fromBase64URL(value: string): ArrayBuffer {
    const base64 = value.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=');
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes.buffer;
}

/** The browser's own JSON conversions, where it has them (WebAuthn L3). */
interface IPublicKeyCredentialJSONStatics {
    parseCreationOptionsFromJSON?: (
        options: JSONObject,
    ) => PublicKeyCredentialCreationOptions;
    parseRequestOptionsFromJSON?: (
        options: JSONObject,
    ) => PublicKeyCredentialRequestOptions;
}

function statics(): IPublicKeyCredentialJSONStatics | undefined {
    return typeof PublicKeyCredential === 'undefined'
        ? undefined
        : (PublicKeyCredential as unknown as IPublicKeyCredentialJSONStatics);
}

// A credential descriptor's id as bytes.
function descriptor(d: JSONObject): PublicKeyCredentialDescriptor {
    return {
        ...(d as unknown as PublicKeyCredentialDescriptor),
        id: fromBase64URL(d.id as string),
    };
}

/**
 * The options of `navigator.credentials.create` from their JSON form.
 *
 * @param options - The `publicKey` object, base64url.
 */
export function parseCreationOptions(
    options: JSONObject,
): PublicKeyCredentialCreationOptions {
    const native = statics()?.parseCreationOptionsFromJSON;
    if (native) return native.call(PublicKeyCredential, options);
    const user = options.user as JSONObject;
    return {
        ...(options as unknown as PublicKeyCredentialCreationOptions),
        challenge: fromBase64URL(options.challenge as string),
        excludeCredentials: (
            (options.excludeCredentials as JSONObject[] | undefined) ?? []
        ).map(descriptor),
        user: {
            ...(user as unknown as PublicKeyCredentialUserEntity),
            id: fromBase64URL(user.id as string),
        },
    };
}

/**
 * The options of `navigator.credentials.get` from their JSON form.
 *
 * @param options - The `publicKey` object, base64url.
 */
export function parseRequestOptions(
    options: JSONObject,
): PublicKeyCredentialRequestOptions {
    const native = statics()?.parseRequestOptionsFromJSON;
    if (native) return native.call(PublicKeyCredential, options);
    return {
        ...(options as unknown as PublicKeyCredentialRequestOptions),
        allowCredentials: (
            (options.allowCredentials as JSONObject[] | undefined) ?? []
        ).map(descriptor),
        challenge: fromBase64URL(options.challenge as string),
    };
}

/** What a credential's response may hold, attestation or assertion. */
interface ICredentialResponse {
    attestationObject?: ArrayBuffer;
    authenticatorData?: ArrayBuffer;
    clientDataJSON: ArrayBuffer;
    getAuthenticatorData?: () => ArrayBuffer;
    getPublicKey?: () => ArrayBuffer | null;
    getPublicKeyAlgorithm?: () => number;
    getTransports?: () => string[];
    signature?: ArrayBuffer;
    userHandle?: ArrayBuffer | null;
}

/**
 * A credential `navigator.credentials.create` or `.get` gave, in its JSON
 * form: its own `toJSON()` when the browser has it, else built the same
 * way (base64url binary values).
 *
 * @param credential - The credential.
 */
export function credentialToJSON(credential: Credential): JSONObject {
    const own = (credential as { toJSON?: () => unknown }).toJSON;
    if (typeof own === 'function') {
        return own.call(credential) as JSONObject;
    }
    const pk = credential as PublicKeyCredential;
    const res = pk.response as unknown as ICredentialResponse;
    const response: JSONObject = {
        clientDataJSON: toBase64URL(res.clientDataJSON),
    };
    if (res.attestationObject) {
        // Created: an attestation.
        response.attestationObject = toBase64URL(res.attestationObject);
        response.transports = res.getTransports?.() ?? [];
        const authData = res.getAuthenticatorData?.();
        if (authData) response.authenticatorData = toBase64URL(authData);
        const publicKey = res.getPublicKey?.();
        if (publicKey) response.publicKey = toBase64URL(publicKey);
        const algorithm = res.getPublicKeyAlgorithm?.();
        if (algorithm !== undefined) response.publicKeyAlgorithm = algorithm;
    } else {
        // Got: an assertion.
        if (res.authenticatorData) {
            response.authenticatorData = toBase64URL(res.authenticatorData);
        }
        if (res.signature) response.signature = toBase64URL(res.signature);
        if (res.userHandle) response.userHandle = toBase64URL(res.userHandle);
    }
    return {
        authenticatorAttachment: pk.authenticatorAttachment ?? undefined,
        clientExtensionResults: pk.getClientExtensionResults?.() ?? {},
        id: pk.id,
        rawId: toBase64URL(pk.rawId),
        response,
        type: pk.type,
    };
}
