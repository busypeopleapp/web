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

interface IExportDataDialogProps {
    onConfirm: () => void;
    onOpenChange: (open: boolean) => void;
    open: boolean;
    /** The workspace the member's data is exported from. */
    workspaceName: string;
}

/**
 * Confirms exporting a member's data from a workspace, on their written
 * request: the archive is the admin's, to hand to the member, and the
 * action goes to the admin log.
 */
export function ExportDataDialog({
    onConfirm,
    onOpenChange,
    open,
    workspaceName,
}: IExportDataDialogProps) {
    const { __ } = useI18N();
    return (
        <AlertDialog open={open} onOpenChange={onOpenChange}>
            <AlertDialogContent data-slot="export-data-dialog">
                <AlertDialogHeader>
                    <AlertDialogTitle>
                        {
                            // @gettext: %s is the workspace's name
                            __(
                                'Export this member’s data from “%s”?',
                                workspaceName,
                            )
                        }
                    </AlertDialogTitle>
                    <AlertDialogDescription>
                        {__(
                            'Only do this on the member’s written request. It is written to the admin log.',
                        )}
                    </AlertDialogDescription>
                </AlertDialogHeader>
                <p className={cn('text-muted-foreground', 'text-sm')}>
                    {__(
                        'The archive will be yours to download, in your My exports, for you to hand to the member. It holds their data from this workspace, not other people’s.',
                    )}
                </p>
                <AlertDialogFooter>
                    <AlertDialogCancel>{__('Cancel')}</AlertDialogCancel>
                    <AlertDialogAction onClick={onConfirm}>
                        {__('Export data')}
                    </AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    );
}
