import type {
    WorkspacesSignInConnectionOutput,
    WorkspacesSignInProviderOutput,
} from '@busypeople/server/client/api';

/** The longest `return` path a sign-in carries. */
const MAX_RETURN_LENGTH = 512;

/** Social sign-in providers by id, with their display name. */
const PROVIDER_NAMES: Readonly<Record<string, string>> = {
    apple: 'Apple',
    github: 'GitHub',
    google: 'Google',
    linkedin: 'LinkedIn',
    microsoft: 'Microsoft',
};

/** The kinds of a workspace's identity providers, with their name. */
const KIND_NAMES: Readonly<Record<string, string>> = {
    ldap: 'LDAP',
    oidc: 'OpenID Connect',
    saml: 'SAML',
};

/**
 * A social provider's display name from its id, or an identity provider's
 * kind (`oidc`...), for places the server names only the id (`data.method`
 * of `SignInMethodRevoked`, an identity whose identity provider was
 * removed); the id itself when unknown.
 *
 * @param id - The provider's id (`google`...) or kind (`oidc`...).
 */
export function providerName(id: string): string {
    return PROVIDER_NAMES[id] ?? KIND_NAMES[id] ?? id;
}

/** The kinds of a workspace's identity providers that name a method. */
const CONNECTION_KINDS = ['ldap', 'oidc', 'saml'] as const;

/**
 * The kind of a workspace's identity provider: OpenID Connect, SAML or an
 * LDAP directory.
 */
export type ConnectionKind = (typeof CONNECTION_KINDS)[number];

/** `true` when the method is at a workspace's identity provider. */
function isConnectionMethod(method: string): boolean {
    return CONNECTION_KINDS.some((kind) => method.startsWith(`${kind}:`));
}

/**
 * The id of the workspace's identity provider a sign-in method names
 * (`<kind>:<connection id>`, the kind `oidc`, `saml` or `ldap`, as `session.method`,
 * `data.method` and the callback's `provider` give it); `null` for a
 * password or a social provider.
 *
 * @param method - The sign-in method.
 */
export function connectionIdOf(
    method: null | string | undefined,
): null | string {
    if (!method || !isConnectionMethod(method)) return null;
    return method.slice(method.indexOf(':') + 1) || null;
}

/**
 * The kind of the workspace's identity provider a sign-in method names
 * (`ldap` for `ldap:<connection id>`...); `null` for a password or a
 * social provider.
 *
 * @param method - The sign-in method.
 */
export function connectionKindOf(
    method: null | string | undefined,
): ConnectionKind | null {
    if (!connectionIdOf(method)) return null;
    const kind = method?.slice(0, method.indexOf(':'));
    return CONNECTION_KINDS.find((k) => k === kind) ?? null;
}

/**
 * The sign-in method of an identity provider of the workspace
 * (`<kind>:<connection id>`), to pass where a provider's id goes.
 *
 * @param kind         - Its kind (`oidc`, `saml`).
 * @param connectionId - The identity provider's id.
 */
export function connectionMethod(kind: string, connectionId: string): string {
    return `${kind}:${connectionId}`;
}

/**
 * The sign-in method a linked identity is at: its social provider's id, or
 * `<kind>:<connection id>` for a workspace's identity provider (its
 * `provider` is that method, or only the kind).
 *
 * @param identity - The identity (from GET /users/me/identities).
 */
export function identityMethod(identity: {
    connection?: null | { id: string };
    provider: string;
}): string {
    if (!identity.connection || connectionIdOf(identity.provider)) {
        return identity.provider;
    }
    return connectionMethod(identity.provider, identity.connection.id);
}

/**
 * The display name of a sign-in method: a social provider's name, or the
 * name of the workspace's identity provider among `connections`. `null`
 * for an identity provider not among them (removed, turned off).
 *
 * @param method      - The method (`google`, `oidc:<connection id>`,
 *                      `saml:<connection id>`).
 * @param connections - The workspace's identity providers.
 */
export function signInMethodName(
    method: string,
    connections: readonly { id: string; name: string }[] = [],
): null | string {
    const id = connectionIdOf(method);
    if (id) return connections.find((c) => c.id === id)?.name || null;
    if (isConnectionMethod(method)) return null;
    return providerName(method);
}

/**
 * The path to come back to after a sign-in, when it is one: a path of the
 * web app (it starts with a single `/`) of at most 512 characters.
 * `undefined` otherwise, the app then opening its default page.
 *
 * @param path - The path, with its query.
 */
export function safeReturn(
    path: null | string | undefined,
): string | undefined {
    if (!path) return undefined;
    if (!path.startsWith('/') || path.startsWith('//')) return undefined;
    if (path.startsWith('/\\')) return undefined;
    if (path.length > MAX_RETURN_LENGTH) return undefined;
    return path;
}

/** What a sign-in at a provider carries besides its start URL. */
export interface ISignInStart {
    /** The path to come back to (see {@link safeReturn}). */
    return?: string;
}

/**
 * A provider's start URL with the sign-in's own parameter: `return`. An
 * invited account is activated by its password only, never here.
 *
 * @param startURL - The provider's `start_url`.
 * @param start    - The parameters to add.
 */
export function signInURL(startURL: string, start: ISignInStart = {}): string {
    let url: URL;
    try {
        url = new URL(startURL);
    } catch {
        return startURL;
    }
    const back = safeReturn(start.return);
    if (back) url.searchParams.set('return', back);
    return url.toString();
}

/** A sign-in button: where it goes and the name it shows. */
export interface ISignInButton {
    href: string;
    key: string;
    /** A social provider, or the workspace's own identity provider. */
    kind: 'connection' | 'provider';
    /**
     * Whose logo it shows: the social provider's id, or the identity
     * provider's kind (`oidc`, `saml`).
     */
    logo: string;
    name: string;
}

/**
 * The sign-in buttons a workspace's login page shows besides its email and
 * password form: its social providers, then its own identity providers
 * that have a start URL (OIDC, SAML; LDAP signs in through the form), in
 * the server's order. Empty when there is none.
 *
 * @param providers   - The social sign-in providers.
 * @param connections - The workspace's own identity providers.
 * @param start       - What the providers' sign-ins carry (return path).
 */
export function signInButtons(
    providers: readonly WorkspacesSignInProviderOutput[],
    connections: readonly WorkspacesSignInConnectionOutput[],
    start: ISignInStart = {},
): ISignInButton[] {
    return [
        ...providers.map((p) => ({
            href: signInURL(p.start_url, start),
            key: `provider:${p.id}`,
            kind: 'provider' as const,
            logo: p.id,
            name: p.name || providerName(p.id),
        })),
        ...connections.flatMap((c) =>
            c.start_url
                ? [
                      {
                          href: signInURL(c.start_url, start),
                          key: `connection:${c.id}`,
                          kind: 'connection' as const,
                          logo: c.kind,
                          name: c.name,
                      },
                  ]
                : [],
        ),
    ];
}

/** Why a sign-in was started, as the callback names it. */
export type SignInIntent = 'activate' | 'link' | 'reauth' | 'signin';

const INTENTS: readonly SignInIntent[] = [
    'activate',
    'link',
    'reauth',
    'signin',
];

/** What the provider's answer brings back to `/auth/callback`. */
export interface ISignInCallback {
    /** The code to trade (signin, activate, reauth). */
    code?: string;
    /** Why it failed (`access_denied`, `unknown_account`...). */
    error?: string;
    intent: SignInIntent;
    /** The provider's id, or `<kind>:<connection id>` (`oidc`, `saml`). */
    provider: string;
    /** Where to go next (see {@link safeReturn}). */
    return?: string;
}

/**
 * Reads the query of `/auth/callback`. `null` when it is not a sign-in's
 * answer (no provider, or an unknown intent).
 *
 * @param search - The page's query.
 */
export function parseSignInCallback(
    search: URLSearchParams,
): ISignInCallback | null {
    const provider = search.get('provider');
    const intent = search.get('intent') ?? 'signin';
    if (!provider || !INTENTS.includes(intent as SignInIntent)) return null;
    return {
        code: search.get('code') || undefined,
        error: search.get('error') || undefined,
        intent: intent as SignInIntent,
        provider,
        return: safeReturn(search.get('return')),
    };
}
