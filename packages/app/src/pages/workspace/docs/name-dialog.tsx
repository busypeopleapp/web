import { useEffect } from 'react';
import { useForm } from 'react-hook-form';

import {
    nameSchema,
    type NameValues,
    toName,
} from '@busypeople/app/pages/workspace/docs/schema';
import { setServiceErrors } from '@busypeople/lib/form/set-service-errors';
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
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

import { zodResolver } from '@hookform/resolvers/zod';

interface INameDialogProps {
    /** Shown on a 409 (a folder's name taken among its siblings). */
    conflict?: string;
    description?: string;
    /** Shown on any other failure. */
    failure: string;
    initialName?: string;
    onOpenChange: (open: boolean) => void;
    /** Saves the name; throws on failure. */
    onSave: (name: string) => Promise<void>;
    open: boolean;
    submitLabel: string;
    title: string;
}

/** Asks for a folder's or page's name, to create or rename it. */
export function NameDialog({
    conflict,
    description,
    failure,
    initialName = '',
    onOpenChange,
    onSave,
    open,
    submitLabel,
    title,
}: INameDialogProps) {
    const { __ } = useI18N();
    const form = useForm<NameValues>({
        defaultValues: { name: initialName },
        resolver: zodResolver(nameSchema),
    });
    const { reset } = form;

    // Opened again: the name it starts from.
    useEffect(() => {
        if (open) reset({ name: initialName });
    }, [initialName, open, reset]);

    const save = async (values: NameValues) => {
        try {
            await onSave(toName(values));
            onOpenChange(false);
        } catch (err) {
            const handled = setServiceErrors(form, err, {
                ...(conflict
                    ? { conflict: { field: 'name', message: conflict } }
                    : {}),
            });
            if (!handled) form.setError('root', { message: failure });
        }
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className={cn('sm:max-w-md')}>
                <DialogHeader>
                    <DialogTitle>{title}</DialogTitle>
                    {description && (
                        <DialogDescription>{description}</DialogDescription>
                    )}
                </DialogHeader>
                <Form
                    className={cn('flex', 'flex-col', 'gap-4')}
                    form={form}
                    onSubmit={save}
                >
                    <FormRootError />
                    <FormInput
                        autoComplete="off"
                        control={form.control}
                        label={__('Name')}
                        name="name"
                        required
                    />
                    <DialogFooter>
                        <FormSubmit>{submitLabel}</FormSubmit>
                    </DialogFooter>
                </Form>
            </DialogContent>
        </Dialog>
    );
}
