import { useEffect, useMemo, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { useNavigate } from 'react-router';

import {
    importSchema,
    type ImportValues,
} from '@busypeople/app/pages/workspace/docs/schema';
import { documentPath } from '@busypeople/app/pages/workspace/docs/use-docs';
import {
    guessFormat,
    hasImages,
    IMPORT_ACCEPT,
    IMPORT_MAX_BYTES,
    importFormat,
    utf8Bytes,
} from '@busypeople/lib/documents/import';
import { describeError } from '@busypeople/lib/error/describe';
import { isPlanLimitError } from '@busypeople/lib/error/service.error';
import { setServiceErrors } from '@busypeople/lib/form/set-service-errors';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '@busypeople/ui/components/dialog';
import {
    Form,
    FormField,
    FormInput,
    FormRootError,
    FormSelect,
    FormSubmit,
    FormTextarea,
} from '@busypeople/ui/components/form';
import {
    Tabs,
    TabsContent,
    TabsList,
    TabsTrigger,
} from '@busypeople/ui/components/tabs';
import useAPI from '@busypeople/ui/hooks/api/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

import { zodResolver } from '@hookform/resolvers/zod';
import { FileUp } from 'lucide-react';
import { toast } from 'sonner';

/** A file's size, short: "12 KB". */
function fileSize(bytes: number): string {
    return bytes < 1024 * 1024
        ? `${Math.max(1, Math.round(bytes / 1024))} KB`
        : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/**
 * A page imported from a Markdown or HTML file (picked or dropped, read
 * here and sent as text) or from text pasted, into a folder; then opened. Its images become links (pages only
 * show the workspace's files): the user is told to upload them again.
 */
export function ImportDialog({
    onCreated,
    onOpenChange,
    parent,
}: {
    /** Created: the tree to read again. */
    onCreated: () => void;
    onOpenChange: (open: boolean) => void;
    /** Its folder; null: the root. */
    parent: null | string;
}) {
    const { __, __p } = useI18N();
    const { documents: api } = useAPI();
    const { workspace } = useWorkspace();
    const { getLogger } = useLogger();
    const navigate = useNavigate();
    const workspaceId = workspace?.id ?? '';
    const tooBig = __(
        'The file is over 1 MB: split it, then import each part.',
    );
    const schema = useMemo(
        () =>
            importSchema({
                format: __('Pick a Markdown (.md) or HTML (.html) file.'),
                size: tooBig,
            }),
        [__, tooBig],
    );
    const form = useForm<ImportValues>({
        defaultValues: {
            content: '',
            file: null,
            format: 'markdown',
            name: '',
            source: 'file',
        },
        resolver: zodResolver(schema),
    });

    const source = useWatch({ control: form.control, name: 'source' });
    const [dragging, setDragging] = useState(false);
    // Pasted text: its format guessed, until the user picks one.
    const pastedText = useWatch({ control: form.control, name: 'content' });
    useEffect(() => {
        if (!form.getFieldState('format').isDirty) {
            form.setValue('format', guessFormat(pastedText));
        }
    }, [form, pastedText]);

    const submit = async (values: ImportValues) => {
        const pasted = values.source === 'paste';
        const format = pasted
            ? values.format
            : values.file && importFormat(values.file);
        if (!format) return;
        try {
            const content = pasted
                ? values.content
                : ((await values.file?.text()) ?? '');
            if (utf8Bytes(content) > IMPORT_MAX_BYTES) {
                form.setError(pasted ? 'content' : 'file', {
                    message: tooBig,
                });
                return;
            }
            const name = values.name.trim();
            const res = await api.documentsImportPost(workspaceId, {
                content,
                folder: parent,
                format,
                ...(name ? { name } : {}),
            });
            onCreated();
            onOpenChange(false);
            if (hasImages(format, content)) {
                toast.info(
                    __(
                        'Its images became links: upload them into the page again.',
                    ),
                );
            }
            void navigate(documentPath(res.data.id));
        } catch (err) {
            getLogger('@busypeople/app/pages/workspace/docs/import').debug(
                'failed to import a page',
                describeError(err),
            );
            if (isPlanLimitError(err)) {
                form.setError('root', {
                    message: __(
                        'Imports aren’t part of this workspace’s plan.',
                    ),
                });
            } else if (!setServiceErrors(form, err)) {
                form.setError('root', {
                    message: __('The file could not be imported.'),
                });
            }
        }
    };

    return (
        <Dialog open onOpenChange={onOpenChange}>
            <DialogContent className={cn('sm:max-w-lg')}>
                <DialogHeader>
                    <DialogTitle>{__('Import a page')}</DialogTitle>
                    <DialogDescription>
                        {__(
                            'From a Markdown or HTML file, or text pasted, up to 1 MB. Images from outside become links: upload them into the page again.',
                        )}
                    </DialogDescription>
                    <p className={cn('text-muted-foreground', 'text-sm')}>
                        {__(
                            'Markdown exported from BusyPeople imports back with its embeds, mentions, callouts, math and toggles, into the same workspace.',
                        )}
                    </p>
                </DialogHeader>
                <Form
                    className={cn('flex', 'flex-col', 'gap-4')}
                    form={form}
                    onSubmit={submit}
                >
                    <FormRootError />
                    <Tabs
                        value={source}
                        onValueChange={(value) =>
                            form.setValue(
                                'source',
                                value === 'paste' ? 'paste' : 'file',
                            )
                        }
                    >
                        <TabsList>
                            <TabsTrigger value="file">
                                {__p('documents-import', 'File')}
                            </TabsTrigger>
                            <TabsTrigger value="paste">
                                {__p('documents-import', 'Paste')}
                            </TabsTrigger>
                        </TabsList>
                        <TabsContent className={cn('pt-2')} value="file">
                            <FormField
                                control={form.control}
                                label={__p('documents-import', 'File')}
                                labelClassName={cn('sr-only')}
                                name="file"
                                required={source === 'file'}
                            >
                                {({ field, id, invalid, required }) => (
                                    <label
                                        className={cn(
                                            'border-2',
                                            'border-dashed',
                                            'cursor-pointer',
                                            'flex',
                                            'flex-col',
                                            'focus-within:ring-2',
                                            'focus-within:ring-ring',
                                            'gap-1',
                                            'hover:bg-accent/50',
                                            'items-center',
                                            'px-4',
                                            'py-8',
                                            'rounded-lg',
                                            'text-center',
                                            'text-sm',

                                            dragging && 'border-primary',
                                            dragging && 'bg-accent',
                                            invalid && 'border-destructive',
                                        )}
                                        data-slot="docs-import-drop"
                                        htmlFor={id}
                                        onDragLeave={() => setDragging(false)}
                                        onDragOver={(event) => {
                                            event.preventDefault();
                                            setDragging(true);
                                        }}
                                        onDrop={(event) => {
                                            event.preventDefault();
                                            setDragging(false);
                                            const dropped =
                                                event.dataTransfer.files[0];
                                            if (dropped) {
                                                field.onChange(dropped);
                                                void form.trigger('file');
                                            }
                                        }}
                                    >
                                        <FileUp
                                            aria-hidden
                                            className={cn(
                                                'size-6',
                                                'text-muted-foreground',
                                            )}
                                        />
                                        {field.value ? (
                                            <span
                                                className={cn(
                                                    'break-all',
                                                    'font-medium',
                                                )}
                                            >
                                                {field.value.name}{' '}
                                                <span
                                                    className={cn(
                                                        'font-normal',
                                                        'text-muted-foreground',
                                                    )}
                                                >
                                                    (
                                                    {fileSize(field.value.size)}
                                                    )
                                                </span>
                                            </span>
                                        ) : (
                                            <span className={cn('font-medium')}>
                                                {__(
                                                    'Drop a file here, or click to pick one',
                                                )}
                                            </span>
                                        )}
                                        <span
                                            className={cn(
                                                'text-muted-foreground',
                                                'text-xs',
                                            )}
                                        >
                                            {__(
                                                'Markdown (.md) or HTML (.html), up to 1 MB',
                                            )}
                                        </span>
                                        <input
                                            accept={IMPORT_ACCEPT}
                                            aria-invalid={invalid}
                                            className={cn('sr-only')}
                                            id={id}
                                            name={field.name}
                                            ref={field.ref}
                                            required={required}
                                            type="file"
                                            onBlur={field.onBlur}
                                            onChange={(event) =>
                                                field.onChange(
                                                    event.target.files?.[0] ??
                                                        null,
                                                )
                                            }
                                        />
                                    </label>
                                )}
                            </FormField>
                        </TabsContent>
                        <TabsContent
                            className={cn('flex', 'flex-col', 'gap-4', 'pt-2')}
                            value="paste"
                        >
                            <FormTextarea
                                control={form.control}
                                controlClassName={cn(
                                    'font-mono',
                                    'max-h-72',
                                    'text-xs',
                                )}
                                label={__p('documents-import', 'Text')}
                                name="content"
                                placeholder={__('Paste Markdown or HTML here…')}
                                required={source === 'paste'}
                                rows={10}
                            />
                            <FormSelect
                                control={form.control}
                                description={__(
                                    'Guessed from what’s pasted; change it if it’s wrong.',
                                )}
                                label={__p('documents-import', 'Format')}
                                name="format"
                                options={[
                                    { label: 'Markdown', value: 'markdown' },
                                    { label: 'HTML', value: 'html' },
                                ]}
                            />
                        </TabsContent>
                    </Tabs>
                    <FormInput
                        control={form.control}
                        description={__(
                            'Left blank: its first heading (then taken out of the page), else its title.',
                        )}
                        label={__('Name')}
                        name="name"
                    />
                    <FormSubmit>{__p('documents-import', 'Import')}</FormSubmit>
                </Form>
            </DialogContent>
        </Dialog>
    );
}
