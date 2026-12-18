/** The setting edited with the time zone picker. */
export const TIME_ZONE = 'workspace.time_zone';

/** The setting picked among the supported languages. */
export const DEFAULT_LOCALE = 'workspace.default_locale';

/** The settings that hide members' civilities and nicknames when off. */
export const NAMING_KEYS: ReadonlySet<string> = new Set([
    'workspace.civility',
    'workspace.nicknames',
]);

/**
 * The email domains members may sign in with: checked with a dry run before
 * it's saved, its admins told how many members it leaves out.
 */
export const ALLOWED_EMAIL_DOMAINS = 'auth.allowed_email_domains';

/** The sign-in methods a workspace allows: `auth.methods.<method>`. */
export const SIGN_IN_METHOD_PREFIX = 'auth.methods.';

/** Members sign in with their email and password. */
export const PASSWORD_METHOD = 'auth.methods.password';

/** The group the sign-in methods are listed in, out of their category. */
export const SIGN_IN_METHODS_GROUP = 'auth.methods';

/**
 * The social provider an `auth.methods.<provider>` setting switches, for
 * its logo; `null` for passwords and other settings.
 *
 * @param key - The setting's key.
 */
export function signInProviderOf(key: string): null | string {
    if (!key.startsWith(SIGN_IN_METHOD_PREFIX) || key === PASSWORD_METHOD) {
        return null;
    }
    return key.slice(SIGN_IN_METHOD_PREFIX.length);
}
