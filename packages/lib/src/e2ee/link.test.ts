import {
    linkCode,
    linkFingerprint,
    newLinkKeyPair,
    openFromLink,
    readLinkCode,
    sealToLink,
} from '@busypeople/lib/e2ee/link';

import { describe, it } from 'vitest';

const LINK = '01900000-0000-7000-8000-0000000000c1';

describe('device links', () => {
    it('reads back a link code', ({ expect }) => {
        const keys = newLinkKeyPair();
        const code = linkCode(LINK, keys.publicKey);
        expect(code).toHaveLength(64);
        expect(readLinkCode(code)).toEqual({
            linkId: LINK,
            publicKey: keys.publicKey,
        });
        expect(readLinkCode('not a code')).toBeNull();
    });

    it('shows 12 digits to compare', ({ expect }) => {
        const keys = newLinkKeyPair();
        expect(linkFingerprint(keys.publicKey)).toMatch(/^\d{4} \d{4} \d{4}$/);
        expect(linkFingerprint(keys.publicKey)).toBe(
            linkFingerprint(keys.publicKey),
        );
    });

    it('seals the payload to the new device only', ({ expect }) => {
        const keys = newLinkKeyPair();
        const payload = new TextEncoder().encode('the signing key');
        const sealed = sealToLink(payload, keys.publicKey);
        expect(new TextDecoder().decode(openFromLink(sealed, keys))).toBe(
            'the signing key',
        );
        // Another device can't open it, and a change is caught.
        expect(() => openFromLink(sealed, newLinkKeyPair())).toThrow();
        const altered = sealed.slice();
        altered[altered.length - 1] ^= 1;
        expect(() => openFromLink(altered, keys)).toThrow();
    });
});
