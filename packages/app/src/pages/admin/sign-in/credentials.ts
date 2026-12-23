import type { SettingsSettingOutput } from '@busypeople/server/client/api';

/** A credential of a provider: an instance setting of the `auth` category. */
export interface ICredential {
    /** Its field in the provider's form, and the end of its setting key. */
    field: string;
    /** A PEM key: a text area. */
    multiline?: boolean;
    /** Never shown again once saved: typed again to replace it. */
    sensitive?: boolean;
}

/**
 * The credentials each provider needs, in the order they are pasted: a
 * client ID and secret, and for Apple its Services ID, team ID, key ID and
 * the `.p8` key.
 *
 * @param provider - The provider's id.
 */
export function providerCredentials(provider: string): ICredential[] {
    if (provider === 'apple') {
        return [
            { field: 'client_id' },
            { field: 'team_id' },
            { field: 'key_id' },
            { field: 'private_key', multiline: true, sensitive: true },
        ];
    }
    return [
        { field: 'client_id' },
        { field: 'client_secret', sensitive: true },
    ];
}

/**
 * The instance setting holding a provider's credential.
 *
 * @param provider - The provider's id.
 * @param field    - The credential (`client_id`...).
 */
export function credentialKey(provider: string, field: string): string {
    return `auth.${provider}.${field}`;
}

/**
 * The instance setting switching a provider on.
 *
 * @param provider - The provider's id.
 */
export function methodKey(provider: string): string {
    return `auth.methods.${provider}`;
}

/**
 * Whether a provider's credential is saved. The server masks a sensitive
 * one whether it is set or not, so it's told by the rest: they are all set
 * when the provider is configured; when it isn't and the others are, this
 * one is missing; otherwise, it is set once edited.
 *
 * @param provider   - The provider's id.
 * @param credential - The credential.
 * @param configured - Whether the server has all of the provider's.
 * @param settings   - The instance's settings, by key.
 */
export function isCredentialSet(
    provider: string,
    credential: ICredential,
    configured: boolean,
    settings: ReadonlyMap<
        string,
        Pick<SettingsSettingOutput, 'last_edited' | 'value'>
    >,
): boolean {
    const setting = (c: ICredential) =>
        settings.get(credentialKey(provider, c.field));
    if (!credential.sensitive) return !!setting(credential)?.value;
    if (configured) return true;
    const othersSet = providerCredentials(provider)
        .filter((c) => !c.sensitive)
        .every((c) => !!setting(c)?.value);
    return !othersSet && !!setting(credential)?.last_edited;
}

/** Where each provider's credentials are made. */
export const PROVIDER_CONSOLES: Readonly<Record<string, string>> = {
    apple: 'https://developer.apple.com/account/resources/',
    github: 'https://github.com/settings/developers',
    google: 'https://console.cloud.google.com/apis/credentials',
    linkedin: 'https://www.linkedin.com/developers/apps',
    microsoft:
        'https://entra.microsoft.com/#view/Microsoft_AAD_RegisteredApps/ApplicationsListBlade',
};
