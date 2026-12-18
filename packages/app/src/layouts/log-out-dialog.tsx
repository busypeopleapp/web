import { useNavigate } from 'react-router';

import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '@busypeople/ui/components/alert-dialog';
import useAuth from '@busypeople/ui/hooks/auth/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';

interface ILogOutDialogProps {
    onOpenChange: (open: boolean) => void;
    open: boolean;
}

/**
 * Asks before logging out; once confirmed, logs out and opens the sign-in
 * page. Shared by the dashboards' Settings menu.
 */
export const LogOutDialog = ({ onOpenChange, open }: ILogOutDialogProps) => {
    const { __ } = useI18N();
    const { logout } = useAuth();
    const navigate = useNavigate();

    return (
        <AlertDialog open={open} onOpenChange={onOpenChange}>
            {/* Only the question: no description. */}
            <AlertDialogContent aria-describedby={undefined}>
                <AlertDialogHeader>
                    <AlertDialogTitle>
                        {__('Are you sure you want to log out?')}
                    </AlertDialogTitle>
                </AlertDialogHeader>
                <AlertDialogFooter>
                    <AlertDialogCancel>{__('Cancel')}</AlertDialogCancel>
                    <AlertDialogAction
                        onClick={() => {
                            logout();
                            navigate('/login');
                        }}
                    >
                        {__('Log out')}
                    </AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    );
};
