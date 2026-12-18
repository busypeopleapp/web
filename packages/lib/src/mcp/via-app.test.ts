import { viaAppLogoURL } from '@busypeople/lib/mcp/via-app';

import { describe, expect, it } from 'vitest';

const api = 'https://api.example.com';

describe('viaAppLogoURL', () => {
    it('asks the API for the logo it gives, at the size wanted', () => {
        expect(
            viaAppLogoURL(
                { logo_uri: `${api}/oauth/clients/c1/logo?v=3` },
                api,
            ),
        ).toBe(`${api}/oauth/clients/c1/logo?v=3&size=64`);
    });

    it('has none when the app has no logo, or is gone', () => {
        expect(viaAppLogoURL({ logo_uri: null }, api)).toBeUndefined();
    });

    it('drops a logo hosted elsewhere', () => {
        expect(
            viaAppLogoURL({ logo_uri: 'https://evil.test/x.png' }, api),
        ).toBeUndefined();
    });
});
