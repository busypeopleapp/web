/** Bytes as base64 (the API's `format: byte`). */
export function toBase64(bytes: Uint8Array): string {
    let binary = '';
    for (const b of bytes) binary += String.fromCharCode(b);
    return btoa(binary);
}

/** Base64 (standard or URL-safe, padded or not) as bytes. */
export function fromBase64(text: string): Uint8Array {
    const normal = text.replace(/-/g, '+').replace(/_/g, '/');
    const padded = normal + '='.repeat((4 - (normal.length % 4)) % 4);
    const binary = atob(padded);
    return Uint8Array.from(binary, (c) => c.charCodeAt(0));
}

/** Bytes as URL-safe base64 without padding, for codes to copy or scan. */
export function toBase64Url(bytes: Uint8Array): string {
    return toBase64(bytes)
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/, '');
}

/** A UUID's 16 bytes, in order. */
export function uuidToBytes(id: string): Uint8Array {
    const hex = id.replace(/-/g, '');
    if (!/^[0-9a-f]{32}$/i.test(hex)) throw new Error('not a UUID');
    return Uint8Array.from({ length: 16 }, (_, i) =>
        parseInt(hex.slice(i * 2, i * 2 + 2), 16),
    );
}

/** 16 bytes as a UUID. */
export function bytesToUuid(bytes: Uint8Array): string {
    if (bytes.length !== 16) throw new Error('not 16 bytes');
    const hex = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** Bytes joined, in order. */
export function concatBytes(...parts: Uint8Array[]): Uint8Array {
    const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
    let at = 0;
    for (const part of parts) {
        out.set(part, at);
        at += part.length;
    }
    return out;
}

/** Whether two byte arrays hold the same bytes. */
export function equalBytes(a: Uint8Array, b: Uint8Array): boolean {
    return a.length === b.length && a.every((v, i) => v === b[i]);
}
