import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '@busypeople/ui/components/alert-dialog';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

interface IEraseDataDialogProps {
    onConfirm: () => void;
    onOpenChange: (open: boolean) => void;
    open: boolean;
    /** The workspace the member's data is erased from. */
    workspaceName: string;
}

/**
 * Confirms erasing a member's data from a workspace, on their written
 * request: what it does, and that it goes to the admin log. A plain
 * confirmation: nothing to type, for instance admins.
 */
export function EraseDataDialog({
    onConfirm,
    onOpenChange,
    open,
    workspaceName,
}: IEraseDataDialogProps) {
    const { __ } = useI18N();
    const consequences = [
        __('This member leaves the workspace for good, now.'),
        __(
            'Their messages and comments are replaced by “Message deleted” and “Comment deleted”.',
        ),
        __(
            'What only they can see is deleted: their private pages, personal calendar, personal boards, and the files they sent in chats and comments.',
        ),
        __(
            'Their shared work stays for the team, without their name: pages, tasks, events and groups.',
        ),
        __('Their account and their other workspaces are not affected.'),
    ];
    return (
        <AlertDialog open={open} onOpenChange={onOpenChange}>
            <AlertDialogContent data-slot="erase-data-dialog">
                <AlertDialogHeader>
                    <AlertDialogTitle>
                        {
                            // @gettext: %s is the workspace's name
                            __(
                                'Erase this member’s data from “%s”?',
                                workspaceName,
                            )
                        }
                    </AlertDialogTitle>
                    <AlertDialogDescription>
                        {__(
                            'Only do this on the member’s written request. It can’t be undone, and it is written to the admin log.',
                        )}
                    </AlertDialogDescription>
                </AlertDialogHeader>
                <ul
                    className={cn(
                        'list-disc',
                        'pl-5',
                        'space-y-1',
                        'text-muted-foreground',
                        'text-sm',
                    )}
                >
                    {consequences.map((text) => (
                        <li key={text}>{text}</li>
                    ))}
                </ul>
                <AlertDialogFooter>
                    <AlertDialogCancel>{__('Cancel')}</AlertDialogCancel>
                    <AlertDialogAction
                        className={cn('bg-destructive', 'text-white')}
                        onClick={onConfirm}
                    >
                        {__('Erase data')}
                    </AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    );
}
