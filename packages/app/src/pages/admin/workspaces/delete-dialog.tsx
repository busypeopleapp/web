import { useMemo } from 'react';
import { useForm } from 'react-hook-form';

import {
    deleteConfirmSchema,
    type DeleteConfirmValues,
} from '@busypeople/app/pages/admin/workspaces/schema';
import { describeError } from '@busypeople/lib/error/describe';
import { isSaaSManagedError } from '@busypeople/lib/error/service.error';
import { setServiceErrors } from '@busypeople/lib/form/set-service-errors';
import type { WorkspacesWorkspaceOutput } from '@busypeople/server/client/api';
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
import { cn } from '@busypeople/ui/lib/utils';

import { zodResolver } from '@hookform/resolvers/zod';
import { Trash2 } from 'lucide-react';

interface IDeleteWorkspaceDialogProps {
    /** Deleted: the server answered `204`. */
    onDeleted: () => void;
    /** Refused because the SaaS manages it: closed, to read it again. */
    onManaged: () => void;
    onOpenChange: (open: boolean) => void;
    open: boolean;
    /** How many days a deleted workspace can be restored. */
    purgeDays: number;
    workspace: WorkspacesWorkspaceOutput;
}

/**
 * Deletes a workspace once its slug is typed again, after saying what
 * happens: its members lose it at once, it can be restored for
 * `purgeDays` days, then everything in it is deleted for good.
 */
export function DeleteWorkspaceDialog({
    onDeleted,
    onManaged,
    onOpenChange,
    open,
    purgeDays,
    workspace,
}: IDeleteWorkspaceDialogProps) {
    const { __, __n } = useI18N();
    const { workspaces: api } = useAPI();
    const { getLogger } = useLogger();
    const schema = useMemo(
        () =>
            deleteConfirmSchema(
                workspace.slug,
                __('This is not the slug of this workspace.'),
            ),
        [__, workspace.slug],
    );
    const form = useForm<DeleteConfirmValues>({
        defaultValues: { slug: '' },
        resolver: zodResolver(schema),
    });

    const onSubmit = async () => {
        const logger = getLogger(
            '@busypeople/app/pages/admin/workspaces/delete-dialog:onSubmit',
        );
        try {
            await api.workspacesIdDelete(workspace.id);
            logger.info('workspace deleted', { id: workspace.id });
            onOpenChange(false);
            onDeleted();
        } catch (err) {
            logger.debug('failed to delete a workspace', {
                id: workspace.id,
                ...describeError(err),
            });
            if (isSaaSManagedError(err)) {
                onOpenChange(false);
                onManaged();
                return;
            }
            if (!setServiceErrors(form, err)) {
                form.setError('root', {
                    message: __('Failed to delete the workspace.'),
                });
            }
        }
    };

    return (
        <Dialog
            open={open}
            onOpenChange={(next) => {
                if (!next) form.reset();
                onOpenChange(next);
            }}
        >
            <DialogContent className={cn('sm:max-w-md')}>
                <DialogHeader>
                    <DialogTitle>
                        {
                            // @gettext: %s is the workspace's name
                            __('Delete %s?', workspace.name)
                        }
                    </DialogTitle>
                    <DialogDescription>
                        {__(
                            'Its members lose access at once and are disconnected.',
                        )}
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
                    <li>
                        {__n(
                            'You can restore it for %s day.',
                            'You can restore it for %s days.',
                            purgeDays,
                            purgeDays,
                        )}
                    </li>
                    <li>
                        {__(
                            'After that, everything in it is deleted for good: projects, tasks, documents, chats, calendars and files.',
                        )}
                    </li>
                </ul>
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
                            __('Type %s to confirm', workspace.slug)
                        }
                        name="slug"
                    />
                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => onOpenChange(false)}
                        >
                            {__('Cancel')}
                        </Button>
                        <FormSubmit variant="destructive">
                            <Trash2 className={cn('size-4')} />
                            {form.formState.isSubmitting
                                ? __('Deleting...')
                                : __('Delete workspace')}
                        </FormSubmit>
                    </DialogFooter>
                </Form>
            </DialogContent>
        </Dialog>
    );
}
