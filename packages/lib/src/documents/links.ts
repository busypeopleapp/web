/** The longest link address the server takes. */
const MAX_LINK_LENGTH = 2048;

/** What a link may lead to, as the server checks it. */
const ALLOWED_SCHEME = /^(https?:|mailto:|tel:)/i;

/** Any scheme (`ftp:`, `javascript:`…), to tell an address without one. */
const ANY_SCHEME = /^[a-z][a-z0-9+.-]*:/i;

/** Looks like an e-mail address. */
const EMAIL = /^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/;

/** Looks like a phone number. */
const PHONE = /^\+?[\d\s().-]{6,}$/;

/**
 * A link address as the server takes it: trimmed, `https://` added to a
 * bare address, `mailto:` to an e-mail address and `tel:` to a phone
 * number. Null when empty, too long, or another scheme (`javascript:`…).
 */
export function normalizeHref(input: string): null | string {
    const value = input.trim();
    if (!value) return null;
    let href: string;
    if (ALLOWED_SCHEME.test(value)) href = value;
    else if (ANY_SCHEME.test(value) && !value.startsWith('localhost:')) {
        return null;
    } else if (EMAIL.test(value)) href = `mailto:${value}`;
    else if (PHONE.test(value)) href = `tel:${value.replace(/[\s().-]/g, '')}`;
    else href = `https://${value.replace(/^\/+/, '')}`;
    return href.length <= MAX_LINK_LENGTH ? href : null;
}
