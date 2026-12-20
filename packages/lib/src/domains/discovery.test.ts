import { parseDiscovery } from '@busypeople/lib/domains/discovery';

import { describe, expect, it } from 'vitest';

describe('parseDiscovery', () => {
    it('reads the API, the app domain and the version', () => {
        expect(
            parseDiscovery({
                api_url: 'https://api.example.com',
                app_domain: 'example.com',
                version: 'v1.9.0',
            }),
        ).toEqual({
            apiURL: 'https://api.example.com',
            appDomain: 'example.com',
            version: 'v1.9.0',
        });
    });

    it('takes a document without version', () => {
        expect(
            parseDiscovery({
                api_url: 'http://localhost:8000',
                app_domain: 'local.example.com',
            }),
        ).toEqual({
            apiURL: 'http://localhost:8000',
            appDomain: 'local.example.com',
        });
    });

    it('drops the trailing slash of the API', () => {
        expect(
            parseDiscovery({
                api_url: 'https://api.example.com/',
                app_domain: 'example.com',
            }),
        ).toEqual({
            apiURL: 'https://api.example.com',
            appDomain: 'example.com',
        });
    });

    it.each([
        ['not an object', 'https://api.example.com'],
        ['null', null],
        ['no API', { app_domain: 'example.com' }],
        ['no domain', { api_url: 'https://api.example.com' }],
        [
            'an API with a path',
            {
                api_url: 'https://api.example.com/v1',
                app_domain: 'example.com',
            },
        ],
        [
            'an API that is no URL',
            { api_url: 'api.example.com', app_domain: 'example.com' },
        ],
        [
            'a domain of one label',
            { api_url: 'https://api.example.com', app_domain: 'localhost' },
        ],
        [
            'a domain with a scheme',
            {
                api_url: 'https://api.example.com',
                app_domain: 'https://example.com',
            },
        ],
    ])('refuses %s', (_, body) => {
        expect(parseDiscovery(body)).toBeNull();
    });
});
