import { useMemo, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { Link } from 'react-router';

import {
    eraseMyDataSchema,
    type EraseMyDataValues,
} from '@busypeople/app/pages/common/erase-my-data/schema';
import { useRequestExport } from '@busypeople/app/pages/common/exports/use-request-export';
import { describeError } from '@busypeople/lib/error/describe';
import {
    getServiceErrorMessage,
    isLastAdminError,
    isServiceError,
} from '@busypeople/lib/error/service.error';
import {
    Alert,
    AlertDescription,
    AlertTitle,
} from '@busypeople/ui/components/alert';
import { Button } from '@busypeople/ui/components/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@busypeople/ui/components/dialog';
import {
    Form,
    FormInput,
    FormRootError,
    FormSubmit,
} from '@busypeople/ui/components/form';
import useAPI from '@busypeople/ui/hooks/api/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

import { zodResolver } from '@hookform/resolvers/zod';
import { FolderDown, ShieldAlert, Trash2 } from 'lucide-react';

interface IEraseMyDataDialogProps {
    /**
     * Whether the user can open the members page, to name another admin
     * when they are the last one: not in a locked workspace.
     */
    canOpenMembers: boolean;
    onOpenChange: (open: boolean) => void;
    open: boolean;
}

/**
 * Erases the user's own data from the open workspace, once they read what
 * happens and typed its slug. Done, they leave the workspace at once: its
 * routes refuse them from then on, so nothing of it is read again. The
 * workspace's last admin is asked to name another one first.
 */
export function EraseMyDataDialog({
    canOpenMembers,
    onOpenChange,
    open,
}: IEraseMyDataDialogProps) {
    const { __, __p } = useI18N();
    const { workspaces: api } = useAPI();
    const { leave, workspace } = useWorkspace();
    const { getLogger } = useLogger();
    const { request: requestExport, requesting } = useRequestExport();
    const slug = workspace?.slug ?? '';
    // The last admin: another one must be named first.
    const [lastAdmin, setLastAdmin] = useState(false);
    const schema = useMemo(
        () =>
            eraseMyDataSchema(
                slug,
                __('This is not the slug of this workspace.'),
            ),
        [__, slug],
    );
    const form = useForm<EraseMyDataValues>({
        defaultValues: { confirm: '' },
        resolver: zodResolver(schema),
    });
    const typed = useWatch({ control: form.control, name: 'confirm' });
    const matches = !!slug && typed.trim() === slug;

    const close = (next: boolean) => {
        if (!next) {
            form.reset();
            setLastAdmin(false);
        }
        onOpenChange(next);
    };

    const onSubmit = async (values: EraseMyDataValues) => {
        if (!workspace) return;
        const logger = getLogger(
            '@busypeople/app/pages/common/erase-my-data/dialog:onSubmit',
        );
        setLastAdmin(false);
        try {
            await api.workspacesMembersMeDataDelete(workspace.id, {
                confirm: values.confirm.trim(),
            });
            logger.info('own data erased from the workspace', {
                workspace: workspace.id,
            });
            // Out at once: every workspace route refuses them now.
            leave?.('erased');
        } catch (err) {
            logger.debug('failed to erase own data', describeError(err));
            if (isLastAdminError(err)) {
                setLastAdmin(true);
                return;
            }
            // 422: the slug didn't match (checked here already).
            form.setError('root', {
                message: isServiceError(err)
                    ? getServiceErrorMessage(err)
                    : __('Your data could not be deleted. Try again.'),
            });
        }
    };

    const consequences = [
        __(
            'You leave this workspace for good, now. If you are invited again later, you start with nothing.',
        ),
        __(
            'Your messages and comments are replaced by “Message deleted” and “Comment deleted”.',
        ),
        __(
            'What only you can see is deleted: your private pages, your personal calendar, your personal boards, and the files you sent in chats and comments.',
        ),
        __(
            'Your shared work stays for the team, without your name: pages, tasks, events and groups.',
        ),
        __('Your account and your other workspaces are not affected.'),
    ];

    return (
        <Dialog open={open} onOpenChange={close}>
            <DialogContent
                className={cn('sm:max-w-lg')}
                data-slot="erase-my-data-dialog"
            >
                <DialogHeader>
                    <DialogTitle>
                        {
                            // @gettext: %s is the workspace's name
                            __(
                                'Delete your data from %s?',
                                workspace?.name ?? '',
                            )
                        }
                    </DialogTitle>
                    <DialogDescription>
                        {__('This can’t be undone.')}
                    </DialogDescription>
                </DialogHeader>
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
                {/* Their data first: the archive comes by mail, then stays
                    in My exports after they left. */}
                <div
                    className={cn(
                        'flex',
                        'flex-col',
                        'gap-2',
                        'items-start',
                        'text-sm',
                    )}
                    data-slot="erase-my-data-export"
                >
                    <p>
                        {__(
                            'Want a copy first? Export your data: you’ll get an email when the archive is ready, and you can still download it from My exports after you leave.',
                        )}
                    </p>
                    <div
                        className={cn(
                            'flex',
                            'flex-wrap',
                            'gap-3',
                            'items-center',
                        )}
                    >
                        <Button
                            disabled={requesting}
                            size="sm"
                            type="button"
                            variant="outline"
                            onClick={() => void requestExport()}
                        >
                            <FolderDown className={cn('size-4')} />
                            {__('Export my data')}
                        </Button>
                        <Link
                            className={cn('hover:underline')}
                            to="/exports"
                            onClick={() => close(false)}
                        >
                            {__p('navigation-settings', 'My exports')}
                        </Link>
                    </div>
                </div>
                {lastAdmin && (
                    <Alert
                        data-slot="erase-my-data-last-admin"
                        variant="warning"
                    >
                        <ShieldAlert className={cn('size-4')} />
                        <AlertTitle>
                            {__('You are the last admin of this workspace')}
                        </AlertTitle>
                        <AlertDescription>
                            <p>
                                {__(
                                    'Make another member an admin first, then delete your data.',
                                )}
                            </p>
                            {canOpenMembers && (
                                <Link
                                    className={cn('font-medium', 'underline')}
                                    to="/workspace/members"
                                    onClick={() => close(false)}
                                >
                                    {__('Go to the members')}
                                </Link>
                            )}
                        </AlertDescription>
                    </Alert>
                )}
                <Form
                    className={cn('flex', 'flex-col', 'gap-4')}
                    form={form}
                    onSubmit={onSubmit}
                >
                    <FormRootError />
                    <FormInput
                        autoComplete="off"
                        control={form.control}
                        label={
                            // @gettext: %s is the workspace's slug
                            __('Type %s to confirm', slug)
                        }
                        name="confirm"
                    />
                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => close(false)}
                        >
                            {__('Cancel')}
                        </Button>
                        <FormSubmit disabled={!matches} variant="destructive">
                            <Trash2 className={cn('size-4')} />
                            {form.formState.isSubmitting
                                ? __('Deleting...')
                                : __('Delete my data')}
                        </FormSubmit>
                    </DialogFooter>
                </Form>
            </DialogContent>
        </Dialog>
    );
}
