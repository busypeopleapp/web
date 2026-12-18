import { concatBytes, uuidToBytes } from '@busypeople/lib/e2ee/bytes';

import { sha512 } from '@noble/hashes/sha2.js';

/** The algorithm's version, first in the hash input. */
const VERSION = 0;
/** Hash rounds per party: one, then 5199 more. */
const ITERATIONS = 5200;
/** 5-byte chunks read per party, 5 digits each. */
const CHUNKS = 6;

// A party's 30 digits.
function partyDigits(user: string, key: Uint8Array): string {
    let hash = sha512(
        concatBytes(
            Uint8Array.of(VERSION >> 8, VERSION & 0xff),
            key,
            uuidToBytes(user),
        ),
    );
    for (let i = 1; i < ITERATIONS; i++) {
        hash = sha512(concatBytes(hash, key));
    }
    let digits = '';
    for (let j = 0; j < CHUNKS; j++) {
        let value = 0n;
        for (const byte of hash.slice(j * 5, j * 5 + 5)) {
            value = (value << 8n) | BigInt(byte);
        }
        digits += String(value % 100000n).padStart(5, '0');
    }
    return digits;
}

/**
 * The safety code two people compare to check each other's signing key:
 * 60 digits, the same on both sides (the party with the lower user id
 * first). Exactly the server's `e2ee.SafetyCode`, which pins a vector.
 */
export function safetyCode(
    userA: string,
    keyA: Uint8Array,
    userB: string,
    keyB: Uint8Array,
): string {
    let a = partyDigits(userA, keyA);
    let b = partyDigits(userB, keyB);
    const idA = uuidToBytes(userA);
    const idB = uuidToBytes(userB);
    for (let i = 0; i < 16; i++) {
        if (idA[i] === idB[i]) continue;
        if (idA[i] > idB[i]) [a, b] = [b, a];
        break;
    }
    return a + b;
}

/** A safety code in groups of 5 digits, easier to read aloud. */
export function safetyGroups(code: string): string[] {
    return code.match(/.{1,5}/g) ?? [];
}

/**
 * Whether a safety code pasted from elsewhere (a message, a mail) is this
 * one: its digits only, spaces and line breaks aside.
 */
export function sameSafetyCode(code: string, pasted: string): boolean {
    const digits = pasted.replace(/\D/g, '');
    return digits.length > 0 && digits === code;
}

/** A safety code to copy: its groups of 5, four a line, as shown. */
export function safetyText(code: string): string {
    const groups = safetyGroups(code);
    const lines: string[] = [];
    for (let i = 0; i < groups.length; i += 4) {
        lines.push(groups.slice(i, i + 4).join(' '));
    }
    return lines.join('\n');
}
