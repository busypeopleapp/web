/** A piece of a contact text: plain text, or a link to open. */
export type ContactPart =
    | { href: string; kind: 'email' | 'phone' | 'url'; text: string }
    | { kind: 'text'; text: string };

// One alternative per kind, tried left to right at each position.
const PATTERN = new RegExp(
    [
        // A web address, with its scheme or starting with www.
        String.raw`(?<url>\b(?:https?://|www\.)[^\s<>"]+)`,
        // An email address.
        String.raw`(?<email>[\w.%+-]+@[\w-]+(?:\.[\w-]+)+)`,
        // A phone number: an optional +, then digits, spaces, dots,
        // dashes and parentheses, with at least 6 digits in all.
        String.raw`(?<phone>(?<![\w+])\+?\(?\d[\d\s().-]{4,}\d(?![\w]))`,
    ].join('|'),
    'gu',
);

/** Punctuation ending a sentence, not the link: left as text. */
const TRAILING = /[.,;:!?'")\]]+$/u;

/** Keeps a closing parenthesis the link opened (a Wikipedia URL…). */
function trimTrailing(raw: string): string {
    let link = raw.replace(TRAILING, '');
    const rest = raw.slice(link.length);
    // Give back the ")" that close a "(" inside the link.
    for (const char of rest) {
        const opened = (link.match(/\(/g) ?? []).length;
        const closed = (link.match(/\)/g) ?? []).length;
        if (char === ')' && opened > closed) link += char;
        else break;
    }
    return link;
}

const digitsOf = (text: string) => text.replace(/\D/g, '');

/**
 * Splits a free contact text (how to reach someone: an email address, a
 * phone number, a link…) into plain text and links: `mailto:` for email
 * addresses, `tel:` for phone numbers, `https:` for web addresses
 * (`www.` ones too). Nothing else is interpreted: no HTML, no Markdown.
 */
export function contactParts(text: string): ContactPart[] {
    const parts: ContactPart[] = [];
    let last = 0;
    const push = (part: ContactPart) => {
        const previous = parts.at(-1);
        if (part.kind === 'text' && previous?.kind === 'text') {
            previous.text += part.text;
        } else if (part.text) {
            parts.push(part);
        }
    };

    for (const match of text.matchAll(PATTERN)) {
        const groups = match.groups ?? {};
        const start = match.index;
        let part: ContactPart | null = null;
        let length = match[0].length;

        if (groups.url) {
            const link = trimTrailing(groups.url);
            length = link.length;
            part = {
                href: link.startsWith('www.') ? `https://${link}` : link,
                kind: 'url',
                text: link,
            };
        } else if (groups.email) {
            const link = trimTrailing(groups.email);
            length = link.length;
            part = { href: `mailto:${link}`, kind: 'email', text: link };
        } else if (groups.phone) {
            const link = groups.phone.trim();
            length = link.length;
            const digits = digitsOf(link);
            if (digits.length >= 6) {
                part = {
                    href: `tel:${link.startsWith('+') ? '+' : ''}${digits}`,
                    kind: 'phone',
                    text: link,
                };
            }
        }

        if (!part) continue;
        push({ kind: 'text', text: text.slice(last, start) });
        push(part);
        last = start + length;
    }
    push({ kind: 'text', text: text.slice(last) });
    return parts;
}

/** A web address with its scheme: the only kind of link of a plain text. */
const WEB_PATTERN = /\bhttps?:\/\/[^\s<>"]+/giu;

/**
 * Splits a text people wrote into plain text and `http(s)` links, and
 * nothing else: no other scheme, no HTML, no Markdown. Its line breaks
 * stay in the text.
 */
export function webLinkParts(
    text: string,
): ({ href: string; text: string } | { href: null; text: string })[] {
    const parts: ReturnType<typeof webLinkParts> = [];
    let last = 0;
    for (const match of text.matchAll(WEB_PATTERN)) {
        const link = trimTrailing(match[0]);
        // "https://" alone, or an address no browser opens.
        if (!URL.canParse(link)) continue;
        if (match.index > last) {
            parts.push({ href: null, text: text.slice(last, match.index) });
        }
        parts.push({ href: link, text: link });
        last = match.index + link.length;
    }
    if (last < text.length) parts.push({ href: null, text: text.slice(last) });
    return parts;
}
