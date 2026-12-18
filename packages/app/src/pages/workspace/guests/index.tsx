import { RouterLink } from '@busypeople/app/layouts/router-link';
import { useCompactPage } from '@busypeople/app/layouts/use-compact-page';
import { useIsWorkspaceAdmin } from '@busypeople/app/layouts/use-workspace-admin';
import { Alert, AlertDescription } from '@busypeople/ui/components/alert';
import { WorkspaceGuests } from '@busypeople/ui/components/workspace-guests';
import useI18N from '@busypeople/ui/hooks/i18n/use';

/**
 * The people from outside the workspace invited to its pages and calls,
 * for its admins. Those invited before guest access was turned off stay
 * listed, and can be revoked.
 */
const Guests = () => {
    const { __ } = useI18N();
    // The server's rule: an admin by membership.
    const isAdmin = useIsWorkspaceAdmin({ instanceAdmins: false });
    useCompactPage({
        description: __(
            'People without an account, invited by email to a page or a call.',
        ),
        title: __('External people'),
    });
    if (!isAdmin) {
        return (
            <Alert>
                <AlertDescription>
                    {__('Only workspace admins can see everyone invited.')}
                </AlertDescription>
            </Alert>
        );
    }
    return <WorkspaceGuests linkComponent={RouterLink} />;
};

export default Guests;
