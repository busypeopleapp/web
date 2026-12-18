import { signInButtons } from '@busypeople/lib/auth/sign-in';
import type {
    WorkspacesSignInConnectionOutput,
    WorkspacesSignInProviderOutput,
} from '@busypeople/server/client/api';
import { Button } from '@busypeople/ui/components/button';
import { ProviderLogo } from '@busypeople/ui/components/provider-logo';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

interface ISignInMethodsProps {
    className?: string;
    /** The workspace's own identity providers, in display order. */
    connections: readonly WorkspacesSignInConnectionOutput[];
    /** The social sign-in providers, in display order. */
    providers: readonly WorkspacesSignInProviderOutput[];
    /** The path to come back to once signed in (at most 512 characters). */
    returnTo?: string;
}

/**
 * The sign-in buttons a workspace offers besides its email and password
 * form: its social providers, then its own identity providers (OIDC,
 * SAML), each going to its start URL with the return path, in the
 * server's order: a plain
 * top-level navigation, the provider's sign-in coming back to
 * `/auth/callback`. An LDAP
 * connection has no start URL: it signs in through the form, no button.
 * Nothing when there is no button.
 */
function SignInMethods({
    className,
    connections,
    providers,
    returnTo,
}: ISignInMethodsProps) {
    const { __ } = useI18N();
    const buttons = signInButtons(providers, connections, {
        return: returnTo,
    });
    if (!buttons.length) return null;

    return (
        <ul
            aria-label={__('Other ways to sign in')}
            className={cn('flex', 'flex-col', 'gap-2', className)}
            data-slot="sign-in-methods"
        >
            {buttons.map((b) => (
                <li key={b.key}>
                    <Button
                        asChild
                        className={cn('w-full')}
                        size="lg"
                        variant="outline"
                    >
                        <a href={b.href}>
                            <ProviderLogo provider={b.logo} />
                            {b.kind === 'connection'
                                ? __('Sign in with %s', b.name)
                                : __('Continue with %s', b.name)}
                        </a>
                    </Button>
                </li>
            ))}
        </ul>
    );
}

export { SignInMethods, type ISignInMethodsProps };
