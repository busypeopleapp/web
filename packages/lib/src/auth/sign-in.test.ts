import {
    connectionIdOf,
    connectionKindOf,
    connectionMethod,
    identityMethod,
    parseSignInCallback,
    providerName,
    safeReturn,
    signInButtons,
    signInMethodName,
    signInURL,
} from '@busypeople/lib/auth/sign-in';

import { describe, it } from 'vitest';

const START = 'https://api.example.com/auth/google/start?workspace=w1';

describe.concurrent('safeReturn()', () => {
    it.concurrent('keeps a path of the app', ({ expect }) => {
        expect(safeReturn('/projects/p1?tab=tasks')).toBe(
            '/projects/p1?tab=tasks',
        );
    });

    it.concurrent('drops what leaves the app', ({ expect }) => {
        expect(safeReturn('https://evil.example.com/')).toBeUndefined();
        expect(safeReturn('//evil.example.com/')).toBeUndefined();
        expect(safeReturn('/\\evil.example.com/')).toBeUndefined();
        expect(safeReturn('projects')).toBeUndefined();
        expect(safeReturn('')).toBeUndefined();
        expect(safeReturn(null)).toBeUndefined();
    });

    it.concurrent('drops a path over 512 characters', ({ expect }) => {
        expect(safeReturn(`/${'a'.repeat(511)}`)).toHaveLength(512);
        expect(safeReturn(`/${'a'.repeat(512)}`)).toBeUndefined();
    });
});

describe.concurrent('signInURL()', () => {
    it.concurrent('is the start URL alone by default', ({ expect }) => {
        expect(signInURL(START)).toBe(START);
    });

    it.concurrent('adds the return path', ({ expect }) => {
        expect(signInURL(START, { return: '/consent?x=1' })).toBe(
            `${START}&return=%2Fconsent%3Fx%3D1`,
        );
    });

    it.concurrent('leaves out an unsafe return path', ({ expect }) => {
        expect(signInURL(START, { return: '//evil.example.com' })).toBe(START);
    });
});

describe.concurrent('signInButtons()', () => {
    it.concurrent('names providers by their name', ({ expect }) => {
        expect(
            signInButtons(
                [{ id: 'google', name: 'Google Workspace', start_url: START }],
                [],
                { return: '/x' },
            ),
        ).toEqual([
            {
                href: `${START}&return=%2Fx`,
                key: 'provider:google',
                kind: 'provider',
                logo: 'google',
                name: 'Google Workspace',
            },
        ]);
    });

    it.concurrent(
        'adds the identity providers with a start URL, with the same parameters',
        ({ expect }) => {
            const SSO = 'https://api.example.com/auth/sso/c1/start';
            expect(
                signInButtons(
                    [],
                    [
                        {
                            id: 'c1',
                            kind: 'oidc',
                            name: 'Acme',
                            start_url: SSO,
                        },
                        { id: 'c2', kind: 'ldap', name: 'Directory' },
                    ],
                    { return: '/x' },
                ),
            ).toEqual([
                {
                    href: `${SSO}?return=%2Fx`,
                    key: 'connection:c1',
                    kind: 'connection',
                    logo: 'oidc',
                    name: 'Acme',
                },
            ]);
        },
    );
});

describe.concurrent('connectionIdOf() and connectionMethod()', () => {
    it.concurrent('reads an identity provider’s method', ({ expect }) => {
        expect(connectionIdOf('oidc:c1')).toBe('c1');
        expect(connectionIdOf('saml:c3')).toBe('c3');
        expect(connectionIdOf('ldap:c4')).toBe('c4');
        expect(connectionMethod('saml', 'c2')).toBe('saml:c2');
        expect(connectionIdOf(connectionMethod('oidc', 'c2'))).toBe('c2');
    });

    it.concurrent('is null for other methods', ({ expect }) => {
        expect(connectionIdOf('password')).toBeNull();
        expect(connectionIdOf('google')).toBeNull();
        expect(connectionIdOf('oidc:')).toBeNull();
        expect(connectionIdOf(null)).toBeNull();
    });
});

describe.concurrent('connectionKindOf()', () => {
    it.concurrent('reads an identity provider’s kind', ({ expect }) => {
        expect(connectionKindOf('ldap:c1')).toBe('ldap');
        expect(connectionKindOf('saml:c1')).toBe('saml');
    });

    it.concurrent('is null for other methods', ({ expect }) => {
        expect(connectionKindOf('password')).toBeNull();
        expect(connectionKindOf('google')).toBeNull();
        expect(connectionKindOf('ldap:')).toBeNull();
        expect(connectionKindOf(undefined)).toBeNull();
    });
});

describe.concurrent('identityMethod()', () => {
    it.concurrent(
        'is the provider, or the identity provider’s method',
        ({ expect }) => {
            expect(
                identityMethod({ connection: null, provider: 'google' }),
            ).toBe('google');
            expect(
                identityMethod({ connection: { id: 'c1' }, provider: 'oidc' }),
            ).toBe('oidc:c1');
            expect(
                identityMethod({ connection: { id: 'c2' }, provider: 'saml' }),
            ).toBe('saml:c2');
            // The provider naming the method whole.
            expect(
                identityMethod({
                    connection: { id: 'c3' },
                    provider: 'ldap:c3',
                }),
            ).toBe('ldap:c3');
        },
    );
});

describe.concurrent('signInMethodName()', () => {
    const connections = [{ id: 'c1', name: 'Acme SSO' }];

    it.concurrent('names an identity provider of the list', ({ expect }) => {
        expect(signInMethodName('oidc:c1', connections)).toBe('Acme SSO');
        expect(signInMethodName('saml:c1', connections)).toBe('Acme SSO');
    });

    it.concurrent('is null for an unknown identity provider', ({ expect }) => {
        expect(signInMethodName('oidc:c2', connections)).toBeNull();
        expect(signInMethodName('oidc:', connections)).toBeNull();
        expect(signInMethodName('saml:', connections)).toBeNull();
    });

    it.concurrent('names a social provider', ({ expect }) => {
        expect(signInMethodName('github')).toBe('GitHub');
    });
});

describe.concurrent('providerName()', () => {
    it.concurrent('names known providers, else the id', ({ expect }) => {
        expect(providerName('github')).toBe('GitHub');
        expect(providerName('saml')).toBe('SAML');
        expect(providerName('other')).toBe('other');
    });
});

describe.concurrent('parseSignInCallback()', () => {
    const parse = (query: string) =>
        parseSignInCallback(new URLSearchParams(query));

    it.concurrent('reads a sign-in with a code', ({ expect }) => {
        expect(
            parse('provider=google&intent=signin&code=c1&return=%2Fx'),
        ).toEqual({
            code: 'c1',
            error: undefined,
            intent: 'signin',
            provider: 'google',
            return: '/x',
        });
    });

    it.concurrent('reads an error', ({ expect }) => {
        expect(
            parse('provider=apple&intent=link&error=identity_taken'),
        ).toEqual({
            code: undefined,
            error: 'identity_taken',
            intent: 'link',
            provider: 'apple',
            return: undefined,
        });
    });

    it.concurrent('drops an unsafe return path', ({ expect }) => {
        expect(
            parse('provider=google&code=c&return=https://evil.example.com')
                ?.return,
        ).toBeUndefined();
    });

    it.concurrent(
        'is null without a provider or with an unknown intent',
        ({ expect }) => {
            expect(parse('code=c')).toBeNull();
            expect(parse('provider=google&intent=steal')).toBeNull();
        },
    );
});
