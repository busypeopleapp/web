import { useEffect, useMemo, useRef } from 'react';
import { useForm, useWatch } from 'react-hook-form';

import {
    emojiFormSchema,
    type EmojiFormValues,
    emptyEmojiForm,
    type IPickedEmojiImage,
} from '@busypeople/app/pages/workspace/emoji/schema';
import { shortcodeFromFileName } from '@busypeople/lib/emoji/custom';
import { describeError } from '@busypeople/lib/error/describe';
import {
    getServiceErrorCode,
    isConflictError,
} from '@busypeople/lib/error/service.error';
import { setServiceErrors } from '@busypeople/lib/form/set-service-errors';
import { isAnimatedGif } from '@busypeople/lib/members/pictures';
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
    FormField,
    FormInput,
    FormRootError,
    FormSubmit,
} from '@busypeople/ui/components/form';
import useAPI from '@busypeople/ui/hooks/api/use';
import useEmoji from '@busypeople/ui/hooks/emoji/use';
import useCustomEmoji from '@busypeople/ui/hooks/emoji/use-custom';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

import { zodResolver } from '@hookform/resolvers/zod';
import { ImagePlus } from 'lucide-react';

/** The types offered by the file picker (the server takes these only). */
const ACCEPT = 'image/gif,image/jpeg,image/png,image/webp';

/**
 * Reads a picked file: its sides (0 when the browser can't decode it, a
 * `type` problem then) and, for a GIF, whether it's animated.
 */
async function readImage(file: File): Promise<IPickedEmojiImage> {
    const url = URL.createObjectURL(file);
    try {
        const sides = await new Promise<{ height: number; width: number }>(
            (resolve) => {
                const img = new Image();
                img.onload = () =>
                    resolve({
                        height: img.naturalHeight,
                        width: img.naturalWidth,
                    });
                img.onerror = () => resolve({ height: 0, width: 0 });
                img.src = url;
            },
        );
        const animated =
            file.type === 'image/gif' &&
            isAnimatedGif(new Uint8Array(await file.arrayBuffer()));
        return {
            animated,
            file,
            name: file.name,
            size: file.size,
            // Not decoded: refused as a type the browser can't read.
            type: sides.width ? file.type : '',
            ...sides,
        };
    } finally {
        URL.revokeObjectURL(url);
    }
}

interface IAddEmojiDialogProps {
    onOpenChange: (open: boolean) => void;
    open: boolean;
}

/**
 * Adds a custom emoji: an image picked (checked in the browser, previewed)
 * and its shortcode, prefilled from the file's name and checked as typed.
 * The emoji is in the list as soon as the server took it.
 */
export function AddEmojiDialog({ onOpenChange, open }: IAddEmojiDialogProps) {
    const { __ } = useI18N();
    const { workspaces: api } = useAPI();
    const { workspace } = useWorkspace();
    const { getLogger } = useLogger();
    const { apply, list } = useCustomEmoji();
    const data = useEmoji();
    const input = useRef<HTMLInputElement>(null);
    const workspaceId = workspace?.id ?? '';

    const schema = useMemo(
        () =>
            emojiFormSchema(
                {
                    image: {
                        animated: __('Animated GIFs aren’t taken.'),
                        not_square: __('The image must be square.'),
                        too_big: __('The image must weigh 256 KB at most.'),
                        too_large: __(
                            'The image must be 512 pixels wide at most.',
                        ),
                        too_small: __(
                            'The image must be at least 32 pixels wide.',
                        ),
                        type: __('Pick a JPEG, PNG, WebP or GIF image.'),
                    },
                    imageMissing: __('Pick an image.'),
                    shortcodeForm: __(
                        '2 to 32 lowercase letters, digits, _ or -.',
                    ),
                    shortcodeStandard: (native) =>
                        __(
                            'This is the shortcode of %s: pick another one.',
                            native,
                        ),
                    shortcodeTaken: __('An emoji already has this shortcode.'),
                },
                {
                    standard: (code) =>
                        data?.catalog.fromShortcode(code)?.native ?? null,
                    taken: (code) => !!list?.some((e) => e.shortcode === code),
                },
            ),
        [__, data, list],
    );

    const form = useForm<EmojiFormValues>({
        defaultValues: emptyEmojiForm,
        mode: 'onChange',
        resolver: zodResolver(schema),
    });
    const { reset } = form;
    const image = useWatch({ control: form.control, name: 'image' });

    // Opened again: empty.
    useEffect(() => {
        if (open) reset(emptyEmojiForm);
    }, [open, reset]);

    // The preview of the image picked.
    const preview = useMemo(
        () => (image ? URL.createObjectURL(image.file) : null),
        [image],
    );
    useEffect(
        () => () => {
            if (preview) URL.revokeObjectURL(preview);
        },
        [preview],
    );

    const pick = async (file: File | undefined) => {
        if (!file) return;
        const picked = await readImage(file);
        form.setValue('image', picked, {
            shouldDirty: true,
            shouldValidate: true,
        });
        // A shortcode not typed yet: the file's name.
        if (!form.getFieldState('shortcode').isDirty) {
            form.setValue('shortcode', shortcodeFromFileName(file.name), {
                shouldValidate: true,
            });
        }
    };

    const save = async (values: EmojiFormValues) => {
        if (!values.image) return;
        try {
            const res = await api.workspacesEmojiShortcodePut(
                workspaceId,
                values.shortcode,
                {
                    // The image's bytes as they are, not a form.
                    data: values.image.file,
                    headers: {
                        'Content-Type':
                            values.image.type || 'application/octet-stream',
                    },
                },
            );
            apply({
                action: 'added',
                created_at: res.data.created_at,
                created_by: res.data.created_by ?? null,
                file: res.data.file,
                shortcode: res.data.shortcode,
            });
            onOpenChange(false);
        } catch (err) {
            getLogger('@busypeople/app/pages/workspace/emoji:add').debug(
                'emoji refused',
                describeError(err),
            );
            const code = getServiceErrorCode(err);
            const status = (err as { response?: { status?: number } }).response
                ?.status;
            if (isConflictError(err)) {
                form.setError('shortcode', {
                    message: __(
                        'This shortcode belonged to a deleted emoji: it can’t be used again.',
                    ),
                });
            } else if (code === 'PlanQuota') {
                form.setError('root', {
                    message: __(
                        'The workspace’s storage is full: ask an admin.',
                    ),
                });
            } else if (code === 'NoStorage') {
                form.setError('root', {
                    message: __(
                        'This BusyPeople instance has no storage for files.',
                    ),
                });
            } else if (status === 403) {
                form.setError('root', {
                    message: __(
                        'You aren’t allowed to add custom emoji in this workspace.',
                    ),
                });
            } else if (
                !setServiceErrors(form, err, { fields: { emoji: 'image' } })
            ) {
                form.setError('root', {
                    message: __('The emoji could not be added.'),
                });
            }
        }
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className={cn('sm:max-w-md')}>
                <DialogHeader>
                    <DialogTitle>{__('Add an emoji')}</DialogTitle>
                    <DialogDescription>
                        {__(
                            'A square image, 32 to 512 pixels, 256 KB at most. Its shortcode can’t be changed later.',
                        )}
                    </DialogDescription>
                </DialogHeader>
                <Form
                    className={cn('flex', 'flex-col', 'gap-4')}
                    form={form}
                    onSubmit={save}
                >
                    <FormRootError />
                    <FormField
                        control={form.control}
                        label={__('Image')}
                        name="image"
                        required
                    >
                        {({ id, invalid }) => (
                            <div
                                className={cn('flex', 'gap-3', 'items-center')}
                            >
                                <div
                                    className={cn(
                                        'border',
                                        'flex',
                                        'items-center',
                                        'justify-center',
                                        'rounded-md',
                                        'shrink-0',
                                        'size-16',
                                    )}
                                >
                                    {preview ? (
                                        <img
                                            alt={__('Preview')}
                                            className={cn(
                                                'object-contain',
                                                'size-12',
                                            )}
                                            src={preview}
                                        />
                                    ) : (
                                        <ImagePlus
                                            aria-hidden
                                            className={cn(
                                                'size-6',
                                                'text-muted-foreground',
                                            )}
                                        />
                                    )}
                                </div>
                                <input
                                    accept={ACCEPT}
                                    aria-invalid={invalid}
                                    className={cn('sr-only')}
                                    id={id}
                                    ref={input}
                                    tabIndex={-1}
                                    type="file"
                                    onChange={(event) => {
                                        void pick(event.target.files?.[0]);
                                        // The same file picked again is read again.
                                        event.target.value = '';
                                    }}
                                />
                                <Button
                                    type="button"
                                    variant="outline"
                                    onClick={() => input.current?.click()}
                                >
                                    {image
                                        ? __('Another image')
                                        : __('Pick an image')}
                                </Button>
                            </div>
                        )}
                    </FormField>
                    <FormInput
                        autoComplete="off"
                        control={form.control}
                        description={__(
                            'Typed between colons in messages, like :party_parrot:',
                        )}
                        label={__('Shortcode')}
                        name="shortcode"
                        required
                    />
                    <DialogFooter>
                        <FormSubmit>{__('Add')}</FormSubmit>
                    </DialogFooter>
                </Form>
            </DialogContent>
        </Dialog>
    );
}
