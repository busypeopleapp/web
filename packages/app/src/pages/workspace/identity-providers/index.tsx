import { Link } from 'react-router';

import { useCompactPage } from '@busypeople/app/layouts/use-compact-page';
import { useIsWorkspaceAdmin } from '@busypeople/app/layouts/use-workspace-admin';
import { Alert, AlertDescription } from '@busypeople/ui/components/alert';
import { IdentityProviders as IdentityProvidersList } from '@busypeople/ui/components/identity-providers';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useWorkspaceState from '@busypeople/ui/hooks/workspace/use-state';
import { cn } from '@busypeople/ui/lib/utils';

/**
 * The workspace's own identity providers (single sign-on, OpenID Connect
 * or SAML), for its admins. A provider signs in only the emails of the
 * domains the workspace verified (the Domains page).
 */
const IdentityProviders = () => {
    const { __ } = useI18N();
    const { readOnly } = useWorkspaceState();
    // The server's rule: an admin by membership.
    const isAdmin = useIsWorkspaceAdmin({ instanceAdmins: false });

    useCompactPage({
        description: __(
            'Let members sign in with your organization’s identity provider.',
        ),
        title: __('Identity providers'),
    });

    if (!isAdmin) {
        return (
            <Alert>
                <AlertDescription>
                    {__(
                        'Only workspace admins can manage its identity providers.',
                    )}
                </AlertDescription>
            </Alert>
        );
    }

    return (
        <div className={cn('flex', 'flex-col', 'gap-6', 'max-w-3xl')}>
            <div
                className={cn(
                    'flex',
                    'flex-col',
                    'gap-2',
                    'text-muted-foreground',
                    'text-sm',
                )}
            >
                <p>
                    {__(
                        'Members sign in with the workspace’s identity provider (Microsoft Entra ID, Okta, Google Workspace, Keycloak, ADFS, or any OpenID Connect or SAML provider) instead of a password.',
                    )}
                </p>
                <p>
                    {__(
                        'An identity provider signs in only people whose email is on one of the domains the workspace verified.',
                    )}{' '}
                    <Link
                        className={cn('text-foreground', 'underline')}
                        to="/workspace/domains"
                    >
                        {__('Verify a domain')}
                    </Link>
                </p>
            </div>
            <IdentityProvidersList readOnly={readOnly} />
        </div>
    );
};

export default IdentityProviders;
