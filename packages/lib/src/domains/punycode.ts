// Punycode (RFC 3492) parameters.
const BASE = 36;
const T_MIN = 1;
const T_MAX = 26;
const SKEW = 38;
const DAMP = 700;
const INITIAL_BIAS = 72;
const INITIAL_N = 128;

/** The prefix of an internationalized label in its ASCII form. */
const ACE_PREFIX = 'xn--';

function adapt(delta: number, points: number, first: boolean): number {
    let d = first ? Math.floor(delta / DAMP) : delta >> 1;
    d += Math.floor(d / points);
    let k = 0;
    while (d > ((BASE - T_MIN) * T_MAX) >> 1) {
        d = Math.floor(d / (BASE - T_MIN));
        k += BASE;
    }
    return k + Math.floor(((BASE - T_MIN + 1) * d) / (d + SKEW));
}

function digit(code: number): number {
    if (code >= 0x30 && code <= 0x39) return code - 22; // 0-9: 26-35
    if (code >= 0x41 && code <= 0x5a) return code - 0x41; // A-Z
    if (code >= 0x61 && code <= 0x7a) return code - 0x61; // a-z
    return BASE;
}

// Decodes a Punycode string (without its prefix); throws when malformed.
function decode(input: string): string {
    const output: number[] = [];
    const last = input.lastIndexOf('-');
    const basic = last < 0 ? 0 : last;
    for (let j = 0; j < basic; j++) {
        const code = input.charCodeAt(j);
        if (code >= 0x80) throw new RangeError('not basic');
        output.push(code);
    }

    let n = INITIAL_N;
    let bias = INITIAL_BIAS;
    let i = 0;
    for (let index = basic > 0 ? basic + 1 : 0; index < input.length;) {
        const oldi = i;
        for (let w = 1, k = BASE; ; k += BASE) {
            if (index >= input.length) throw new RangeError('bad input');
            const d = digit(input.charCodeAt(index++));
            if (d >= BASE) throw new RangeError('bad digit');
            i += d * w;
            const t = k <= bias ? T_MIN : k >= bias + T_MAX ? T_MAX : k - bias;
            if (d < t) break;
            w *= BASE - t;
            if (!Number.isSafeInteger(i) || !Number.isSafeInteger(w)) {
                throw new RangeError('overflow');
            }
        }
        const points = output.length + 1;
        bias = adapt(i - oldi, points, oldi === 0);
        n += Math.floor(i / points);
        i %= points;
        if (n > 0x10ffff) throw new RangeError('overflow');
        output.splice(i++, 0, n);
    }
    return String.fromCodePoint(...output);
}

/**
 * A domain name for people to read: its internationalized labels
 * (`xn--…`) decoded to Unicode, the others as they are. A label that does
 * not decode stays in its ASCII form.
 *
 * @param domain - The domain, in its ASCII form (as the server stores it).
 */
export function domainToUnicode(domain: string): string {
    return domain
        .split('.')
        .map((label) => {
            if (!label.toLowerCase().startsWith(ACE_PREFIX)) return label;
            try {
                return decode(label.slice(ACE_PREFIX.length));
            } catch {
                return label;
            }
        })
        .join('.');
}
