import { clientLogoURL } from '@busypeople/lib/oauth/logo';

import { describe, expect, it } from 'vitest';

const api = 'https://api.example.com';

describe('clientLogoURL', () => {
    it('has none without a logo', () => {
        expect(clientLogoURL(null, api)).toBeUndefined();
        expect(clientLogoURL(undefined, api)).toBeUndefined();
        expect(clientLogoURL('', api)).toBeUndefined();
    });

    it('keeps a logo served by the API', () => {
        expect(clientLogoURL(`${api}/oauth/clients/c1/logo?v=2`, api)).toBe(
            `${api}/oauth/clients/c1/logo?v=2`,
        );
    });

    it('asks the API for a size, keeping the version', () => {
        expect(
            clientLogoURL(`${api}/oauth/clients/c1/logo?v=2`, api, 128),
        ).toBe(`${api}/oauth/clients/c1/logo?v=2&size=128`);
        expect(clientLogoURL('data:image/png;base64,AAAA', api, 128)).toBe(
            'data:image/png;base64,AAAA',
        );
    });

    it('makes a path on the API absolute', () => {
        expect(clientLogoURL('/oauth/clients/c1/logo', api)).toBe(
            `${api}/oauth/clients/c1/logo`,
        );
    });

    it('keeps an inline image', () => {
        expect(clientLogoURL('data:image/png;base64,AAAA', api)).toBe(
            'data:image/png;base64,AAAA',
        );
    });

    it('drops a logo hosted elsewhere, which the policy would block', () => {
        expect(
            clientLogoURL('https://chatgpt.com/logo.png', api),
        ).toBeUndefined();
        expect(
            clientLogoURL('https://api.example.com.evil.test/logo.png', api),
        ).toBeUndefined();
        expect(clientLogoURL('javascript:alert(1)', api)).toBeUndefined();
    });
});
