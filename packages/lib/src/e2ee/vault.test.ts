import { isAllowedOrigin, vaultURL } from '@busypeople/lib/e2ee/vault';

import { describe, expect, it } from 'vitest';

const vault = {
    hostname: 'local.busypeople.app',
    port: '',
    protocol: 'https:',
};

describe('key vault', () => {
    it('is served from the app domain', () => {
        expect(
            vaultURL('local.busypeople.app', { port: '', protocol: 'https:' }),
        ).toBe('https://local.busypeople.app/e2ee-vault.html');
        expect(
            vaultURL('busypeople.test', { port: '8443', protocol: 'https:' }),
        ).toBe('https://busypeople.test:8443/e2ee-vault.html');
    });

    it.each([
        ['https://local.busypeople.app', false],
        ['https://admin.local.busypeople.app', false],
        ['https://test.local.busypeople.app', true],
        ['https://a.b.local.busypeople.app', false],
        ['http://test.local.busypeople.app', false],
        ['https://test.local.busypeople.app:8443', false],
        ['https://evil-local.busypeople.app', false],
        ['https://local.busypeople.app.evil.com', false],
        ['null', false],
    ])('allows %s: %s', (origin, allowed) => {
        expect(isAllowedOrigin(origin, vault)).toBe(allowed);
    });
});
