import { useEffect, useMemo } from 'react';
import { useForm } from 'react-hook-form';

import { normalizeHref } from '@busypeople/lib/documents/links';
import {
    Dialog,
    DialogContent,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@busypeople/ui/components/dialog';
import { Form, FormInput, FormSubmit } from '@busypeople/ui/components/form';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { linkSchema, type LinkValues } from '@busypeople/ui/lib/rich-text-link';
import { cn } from '@busypeople/ui/lib/utils';

import { zodResolver } from '@hookform/resolvers/zod';

interface ILinkDialogProps {
    /** The link to insert: its address (completed) and text. */
    onInsert: (link: { href: string; text: string }) => void;
    onOpenChange: (open: boolean) => void;
    open: boolean;
}

const EMPTY: LinkValues = { href: '', text: '' };

/**
 * Asks for a link to insert where `/` was typed: its address, completed
 * with `https://` or `mailto:` when left out, and an optional text.
 */
export function LinkDialog({ onInsert, onOpenChange, open }: ILinkDialogProps) {
    const { __, __p } = useI18N();
    const schema = useMemo(
        () =>
            linkSchema(
                __('Enter a web address, an e-mail address or a phone number.'),
            ),
        [__],
    );
    const form = useForm<LinkValues>({
        defaultValues: EMPTY,
        resolver: zodResolver(schema),
    });
    const { reset } = form;

    useEffect(() => {
        if (open) reset(EMPTY);
    }, [open, reset]);

    const insert = (values: LinkValues) => {
        const href = normalizeHref(values.href);
        if (!href) return;
        onInsert({ href, text: values.text.trim() || values.href.trim() });
        onOpenChange(false);
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent
                className={cn('sm:max-w-md')}
                data-slot="rich-text-editor-link-dialog"
            >
                <DialogHeader>
                    <DialogTitle>{__('Insert a link')}</DialogTitle>
                </DialogHeader>
                <Form
                    className={cn('flex', 'flex-col', 'gap-4')}
                    form={form}
                    onSubmit={insert}
                >
                    <FormInput
                        autoComplete="off"
                        control={form.control}
                        label={__p('link-field', 'Address')}
                        name="href"
                        placeholder="https://"
                        required
                    />
                    <FormInput
                        autoComplete="off"
                        control={form.control}
                        description={__(
                            'Optional: the address is shown otherwise.',
                        )}
                        label={__p('link-field', 'Text')}
                        name="text"
                    />
                    <DialogFooter>
                        <FormSubmit>{__p('link-dialog', 'Insert')}</FormSubmit>
                    </DialogFooter>
                </Form>
            </DialogContent>
        </Dialog>
    );
}
