import * as React from 'react';
import { useForm, useWatch } from 'react-hook-form';

import {
    AlertDialog,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '@busypeople/ui/components/alert-dialog';
import { Button } from '@busypeople/ui/components/button';
import { Form, FormInput } from '@busypeople/ui/components/form';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

import { zodResolver } from '@hookform/resolvers/zod';
import { Trash2 } from 'lucide-react';
import * as z from 'zod';

const schema = z.object({ name: z.string() });
type Values = z.infer<typeof schema>;

interface IProjectDeleteDialogProps {
    /** Deletes the project; a thrown error is said in the dialog. */
    onConfirm: () => Promise<void>;
    onOpenChange: (open: boolean) => void;
    open: boolean;
    /** The project's name, typed to confirm. */
    projectName: string;
}

/**
 * Confirms deleting a project for good: its tasks, boards, milestones,
 * sprints and labels go with it, and the pages in its folder to the
 * trash. The project's name is typed
 * to confirm (spaces around it ignored). Stays open while deleting; a
 * failure is said here.
 */
function ProjectDeleteDialog({
    onConfirm,
    onOpenChange,
    open,
    projectName,
}: IProjectDeleteDialogProps) {
    const { __ } = useI18N();
    const [failed, setFailed] = React.useState(false);
    const form = useForm<Values>({
        defaultValues: { name: '' },
        resolver: zodResolver(schema),
    });
    const typed = useWatch({ control: form.control, name: 'name' });
    const matches = typed.trim() === projectName.trim();
    const busy = form.formState.isSubmitting;

    // Each opening starts empty.
    React.useEffect(() => {
        if (open) {
            form.reset({ name: '' });
            setFailed(false);
        }
    }, [form, open]);

    const submit = async () => {
        if (!matches) return;
        setFailed(false);
        try {
            await onConfirm();
            onOpenChange(false);
        } catch {
            setFailed(true);
        }
    };

    return (
        <AlertDialog
            open={open}
            onOpenChange={(next) => {
                if (busy) return;
                onOpenChange(next);
            }}
        >
            <AlertDialogContent data-slot="project-delete-dialog">
                <Form
                    className={cn('flex', 'flex-col', 'gap-4')}
                    form={form}
                    onSubmit={submit}
                >
                    <AlertDialogHeader>
                        <AlertDialogTitle>
                            {__('Delete the project %s?', projectName)}
                        </AlertDialogTitle>
                        <AlertDialogDescription>
                            {__(
                                'Its tasks, boards, milestones, sprints and labels are deleted with it, for everyone. This cannot be undone: to keep them read-only, archive the project instead. The pages in its folder go to the trash, where they can be restored.',
                            )}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <FormInput
                        autoComplete="off"
                        control={form.control}
                        ignorePasswordManagers
                        label={__('Type %s to confirm', projectName)}
                        name="name"
                    />
                    {failed && (
                        <p
                            className={cn('text-destructive', 'text-sm')}
                            role="alert"
                        >
                            {__('The project could not be deleted.')}
                        </p>
                    )}
                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={busy}>
                            {__('Cancel')}
                        </AlertDialogCancel>
                        <Button
                            disabled={!matches || busy}
                            type="submit"
                            variant="destructive"
                        >
                            <Trash2 className={cn('size-4')} />
                            {__('Delete the project')}
                        </Button>
                    </AlertDialogFooter>
                </Form>
            </AlertDialogContent>
        </AlertDialog>
    );
}

export { ProjectDeleteDialog, type IProjectDeleteDialogProps };
