import { useCompactPage } from '@busypeople/app/layouts/use-compact-page';
import { useIsWorkspaceAdmin } from '@busypeople/app/layouts/use-workspace-admin';
import { Alert, AlertDescription } from '@busypeople/ui/components/alert';
import { VerifiedDomains } from '@busypeople/ui/components/verified-domains';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useWorkspaceState from '@busypeople/ui/hooks/workspace/use-state';
import { cn } from '@busypeople/ui/lib/utils';

/**
 * The domains the workspace proves it owns (a DNS TXT record), for its
 * admins: verified ones let the workspace's own identity providers sign in
 * emails of those domains. Not the allowed email domains, which only
 * restrict who can be a member.
 */
const Domains = () => {
    const { __ } = useI18N();
    const { readOnly } = useWorkspaceState();
    // The server's rule: an admin by membership.
    const isAdmin = useIsWorkspaceAdmin({ instanceAdmins: false });

    useCompactPage({
        description: __('Prove the workspace owns a domain with a DNS record.'),
        title: __('Domains'),
    });

    if (!isAdmin) {
        return (
            <Alert>
                <AlertDescription>
                    {__('Only workspace admins can manage its domains.')}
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
                        'The workspace proves it owns a domain with a DNS TXT record. Verified domains will let the workspace’s own identity providers (enterprise single sign-on) sign in people with emails of those domains.',
                    )}
                </p>
                <p>
                    {__(
                        'This is not the same as the allowed email domains (in the settings), which only restrict who can be a member and need no proof.',
                    )}
                </p>
            </div>
            <VerifiedDomains readOnly={readOnly} />
        </div>
    );
};

export default Domains;
