import { useState } from 'react';
import { useForm } from 'react-hook-form';

import {
    captionAttributes,
    captionSchema,
    type CaptionValues,
    captionValues,
} from '@busypeople/lib/documents/captions';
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
    FormSubmit,
    FormTextarea,
} from '@busypeople/ui/components/form';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

import { zodResolver } from '@hookform/resolvers/zod';
import { Captions } from 'lucide-react';

/** A block's title and description, null for none. */
export interface ICaption {
    description: null | string;
    title: null | string;
}

/** Sets a block's title and description; both blank removes them. */
export function CaptionDialog({
    attrs,
    onOpenChange,
    onSave,
}: {
    attrs: Record<string, unknown>;
    onOpenChange: (open: boolean) => void;
    onSave: (caption: ICaption) => void;
}) {
    const { __, __p } = useI18N();
    const form = useForm<CaptionValues>({
        defaultValues: captionValues(attrs),
        resolver: zodResolver(captionSchema),
    });
    return (
        <Dialog open onOpenChange={onOpenChange}>
            <DialogContent className={cn('sm:max-w-lg')}>
                <DialogHeader>
                    <DialogTitle>{__('Title and description')}</DialogTitle>
                    <DialogDescription>
                        {__(
                            'The title shows above the block, the description under it as a caption.',
                        )}
                    </DialogDescription>
                </DialogHeader>
                <Form
                    className={cn('flex', 'flex-col', 'gap-4')}
                    form={form}
                    onSubmit={(values) => {
                        onSave(captionAttributes(values));
                        onOpenChange(false);
                    }}
                >
                    <FormInput
                        control={form.control}
                        label={__p('block-caption', 'Title')}
                        name="title"
                    />
                    <FormTextarea
                        control={form.control}
                        label={__('Description')}
                        name="description"
                        rows={4}
                    />
                    <DialogFooter>
                        <Button
                            type="button"
                            variant="ghost"
                            onClick={() => onOpenChange(false)}
                        >
                            {__('Cancel')}
                        </Button>
                        <FormSubmit>{__('Save')}</FormSubmit>
                    </DialogFooter>
                </Form>
            </DialogContent>
        </Dialog>
    );
}

/**
 * The button of a block's controls that sets its title and description,
 * and its dialog.
 */
export function CaptionButton({
    attrs,
    className,
    onSave,
}: {
    attrs: Record<string, unknown>;
    className?: string;
    onSave: (caption: ICaption) => void;
}) {
    const { __ } = useI18N();
    const [open, setOpen] = useState(false);
    const label = __('Title and description');
    return (
        <>
            <button
                aria-label={label}
                className={cn(
                    'cursor-pointer',
                    'hover:bg-muted',
                    'p-1',
                    'rounded-sm',
                    'text-muted-foreground',

                    className,
                )}
                data-slot="rich-text-editor-caption-button"
                title={label}
                type="button"
                onClick={() => setOpen(true)}
            >
                <Captions className={cn('size-4')} />
            </button>
            {open && (
                <CaptionDialog
                    attrs={attrs}
                    onOpenChange={setOpen}
                    onSave={onSave}
                />
            )}
        </>
    );
}
