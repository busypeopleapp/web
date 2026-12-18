import * as React from 'react';

import type { CallBackground } from '@busypeople/lib/chats/call-setup';
import { Button } from '@busypeople/ui/components/button';
import { Label } from '@busypeople/ui/components/label';
import { Switch } from '@busypeople/ui/components/switch';
import useFileURL from '@busypeople/ui/hooks/files/use-file-url';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

import {
    Ban,
    Droplet,
    Droplets,
    LoaderCircle,
    Plus,
    ScanFace,
    Share2,
    Trash2,
    Users,
    Waves,
    X,
} from 'lucide-react';

/** A built-in background, as shown. */
export interface IBuiltinBackgroundItem {
    id: string;
    label: string;
    url: string;
}

/** A custom background of the workspace, as shown. */
export interface ICustomBackgroundItem {
    /** Its image file. */
    id: string;
    name: string;
    /** Whose it is, for one shared by someone else. */
    ownerName?: string;
    shared: boolean;
    width?: null | number;
}

/** The workspace's custom backgrounds: absent when they are off. */
export interface ICustomBackgrounds {
    /** Adding one of the user's (an image file). */
    adding: boolean;
    /** The user may add another (under their limit). */
    canAdd: boolean;
    /** The last action's failure, said once. */
    error: null | string;
    loading: boolean;
    /** The user's own. */
    mine: ICustomBackgroundItem[];
    onAdd: (file: File) => void;
    onDelete: (id: string) => void;
    /** A workspace admin stops sharing someone else's; absent otherwise. */
    onRemove?: (id: string) => void;
    onShare: (id: string, shared: boolean) => void;
    /** Shared by others. */
    shared: ICustomBackgroundItem[];
}

interface ICallBackgroundsProps {
    builtins: IBuiltinBackgroundItem[];
    /** The camera follows the face (with `onCentered`). */
    centered?: boolean;
    custom?: ICustomBackgrounds;
    /** The last one picked couldn't run in this browser. */
    failed?: boolean;
    /** Turns centering on the face on or off; absent: not offered. */
    onCentered?: (centered: boolean) => void;
    onSelect: (background: CallBackground) => void;
    selected: CallBackground;
}

const same = (a: CallBackground, b: CallBackground) =>
    a.kind === b.kind &&
    (a.kind !== 'blur' || a.level === (b as typeof a).level) &&
    (!('id' in a) || a.id === (b as typeof a).id);

/** A tile of the picker: a choice, pressed when it's the current one. */
function Tile({
    children,
    label,
    onClick,
    pressed,
}: React.PropsWithChildren<{
    label: string;
    onClick: () => void;
    pressed: boolean;
}>) {
    return (
        <button
            aria-label={label}
            aria-pressed={pressed}
            className={cn(
                'aspect-video',
                'bg-muted',
                'flex',
                'focus-visible:outline-none',
                'focus-visible:ring-2',
                'focus-visible:ring-ring',
                'items-center',
                'justify-center',
                'overflow-hidden',
                'relative',
                'rounded-md',
                'text-muted-foreground',
                'w-full',

                pressed && 'ring-2',
                pressed && 'ring-primary',
            )}
            title={label}
            type="button"
            onClick={onClick}
        >
            {children}
        </button>
    );
}

/** A custom background's thumbnail. */
function CustomImage({ item }: { item: ICustomBackgroundItem }) {
    const { url } = useFileURL(item.id, 128, undefined, item.width);
    return url ? (
        <img
            alt=""
            className={cn('h-full', 'object-cover', 'w-full')}
            src={url}
        />
    ) : (
        <LoaderCircle className={cn('animate-spin', 'size-4')} />
    );
}

function Section({
    children,
    columns = 3,
    title,
}: React.PropsWithChildren<{ columns?: 3 | 4; title: string }>) {
    return (
        <section className={cn('flex', 'flex-col', 'gap-2')}>
            <h3
                className={cn(
                    'font-medium',
                    'text-muted-foreground',
                    'text-xs',
                )}
            >
                {title}
            </h3>
            <div
                className={cn(
                    'gap-2',
                    'grid',
                    columns === 4 ? 'grid-cols-4' : 'grid-cols-3',
                )}
            >
                {children}
            </div>
        </section>
    );
}

/**
 * What shows behind the user in a video call: nothing, a blur (three
 * levels), one of the app's images, or a custom one (shared in the
 * workspace, or the user's own, which they share, stop sharing or delete).
 */
export function CallBackgrounds({
    builtins,
    centered = false,
    custom,
    failed = false,
    onCentered,
    onSelect,
    selected,
}: ICallBackgroundsProps) {
    const { __ } = useI18N();
    const picker = React.useRef<HTMLInputElement>(null);

    const blurs = [
        { icon: Ban, label: __('No effect'), value: { kind: 'none' } },
        {
            icon: Droplet,
            label: __('Light blur'),
            value: { kind: 'blur', level: 1 },
        },
        {
            icon: Droplets,
            label: __('Blur'),
            value: { kind: 'blur', level: 2 },
        },
        {
            icon: Waves,
            label: __('Strong blur'),
            value: { kind: 'blur', level: 3 },
        },
    ] as const;

    return (
        <div
            className={cn('flex', 'flex-col', 'gap-4')}
            data-slot="call-backgrounds"
        >
            {failed && (
                <p className={cn('text-destructive', 'text-xs')}>
                    {__(
                        'Backgrounds can’t run in this browser: your camera is shown as it is.',
                    )}
                </p>
            )}
            {onCentered && (
                <div
                    className={cn(
                        'flex',
                        'gap-3',
                        'items-center',
                        'justify-between',
                    )}
                >
                    <Label
                        className={cn('flex', 'gap-2', 'items-center')}
                        htmlFor="call-centered"
                    >
                        <ScanFace className={cn('size-4')} />
                        {__('Center on my face')}
                    </Label>
                    <Switch
                        checked={centered}
                        id="call-centered"
                        onCheckedChange={onCentered}
                    />
                </div>
            )}
            <Section columns={4} title={__('Blur')}>
                {blurs.map((b) => (
                    <Tile
                        key={b.label}
                        label={b.label}
                        pressed={same(selected, b.value)}
                        onClick={() => onSelect(b.value)}
                    >
                        <b.icon className={cn('size-4')} />
                    </Tile>
                ))}
            </Section>
            {builtins.length > 0 && (
                <Section title={__('Built-in')}>
                    {builtins.map((b) => (
                        <Tile
                            key={b.id}
                            label={b.label}
                            pressed={same(selected, {
                                id: b.id,
                                kind: 'builtin',
                            })}
                            onClick={() =>
                                onSelect({ id: b.id, kind: 'builtin' })
                            }
                        >
                            <img
                                alt=""
                                className={cn(
                                    'h-full',
                                    'object-cover',
                                    'w-full',
                                )}
                                src={b.url}
                            />
                        </Tile>
                    ))}
                </Section>
            )}
            {custom && (
                <>
                    {custom.shared.length > 0 && (
                        <Section title={__('Shared in the workspace')}>
                            {custom.shared.map((item) => (
                                <div
                                    className={cn('flex', 'flex-col', 'gap-1')}
                                    key={item.id}
                                >
                                    <div className={cn('relative')}>
                                        <Tile
                                            label={item.name}
                                            pressed={same(selected, {
                                                id: item.id,
                                                kind: 'custom',
                                            })}
                                            onClick={() =>
                                                onSelect({
                                                    id: item.id,
                                                    kind: 'custom',
                                                })
                                            }
                                        >
                                            <CustomImage item={item} />
                                        </Tile>
                                        {custom.onRemove && (
                                            <Button
                                                aria-label={__(
                                                    'Remove from the workspace',
                                                )}
                                                className={cn(
                                                    'absolute',
                                                    'right-0.5',
                                                    'size-6',
                                                    'top-0.5',
                                                )}
                                                confirmOnClick={{
                                                    message: __(
                                                        'It is deleted for everyone.',
                                                    ),
                                                    title: __(
                                                        'Remove this background?',
                                                    ),
                                                }}
                                                size="icon-sm"
                                                title={__(
                                                    'Remove from the workspace',
                                                )}
                                                type="button"
                                                variant="secondary"
                                                onClick={() =>
                                                    custom.onRemove?.(item.id)
                                                }
                                            >
                                                <X />
                                            </Button>
                                        )}
                                    </div>
                                    {item.ownerName && (
                                        <span
                                            className={cn(
                                                'text-muted-foreground',
                                                'text-xs',
                                                'truncate',
                                            )}
                                        >
                                            {item.ownerName}
                                        </span>
                                    )}
                                </div>
                            ))}
                        </Section>
                    )}
                    <Section title={__('Mine')}>
                        {custom.mine.map((item) => (
                            <div
                                className={cn('flex', 'flex-col', 'gap-1')}
                                key={item.id}
                            >
                                <Tile
                                    label={item.name}
                                    pressed={same(selected, {
                                        id: item.id,
                                        kind: 'custom',
                                    })}
                                    onClick={() =>
                                        onSelect({
                                            id: item.id,
                                            kind: 'custom',
                                        })
                                    }
                                >
                                    <CustomImage item={item} />
                                    {item.shared && (
                                        <Users
                                            aria-label={__('Shared')}
                                            className={cn(
                                                'absolute',
                                                'bg-background/80',
                                                'left-1',
                                                'p-0.5',
                                                'rounded',
                                                'size-5',
                                                'top-1',
                                            )}
                                        />
                                    )}
                                </Tile>
                                <div className={cn('flex', 'justify-center')}>
                                    <Button
                                        aria-label={
                                            item.shared
                                                ? __('Stop sharing')
                                                : __('Share with the workspace')
                                        }
                                        aria-pressed={item.shared}
                                        size="icon-sm"
                                        title={
                                            item.shared
                                                ? __('Stop sharing')
                                                : __('Share with the workspace')
                                        }
                                        type="button"
                                        variant={
                                            item.shared ? 'secondary' : 'ghost'
                                        }
                                        onClick={() =>
                                            custom.onShare(
                                                item.id,
                                                !item.shared,
                                            )
                                        }
                                    >
                                        <Share2 />
                                    </Button>
                                    <Button
                                        aria-label={__('Delete')}
                                        confirmOnClick={{
                                            message: __(
                                                'The image is deleted, for everyone it was shared with too.',
                                            ),
                                            title: __(
                                                'Delete this background?',
                                            ),
                                        }}
                                        size="icon-sm"
                                        title={__('Delete')}
                                        type="button"
                                        variant="ghost"
                                        onClick={() => custom.onDelete(item.id)}
                                    >
                                        <Trash2 />
                                    </Button>
                                </div>
                            </div>
                        ))}
                        {custom.canAdd && (
                            <Tile
                                label={__('Add an image')}
                                pressed={false}
                                onClick={() => picker.current?.click()}
                            >
                                {custom.adding ? (
                                    <LoaderCircle
                                        className={cn('animate-spin', 'size-5')}
                                    />
                                ) : (
                                    <Plus className={cn('size-5')} />
                                )}
                            </Tile>
                        )}
                    </Section>
                    {custom.loading && (
                        <LoaderCircle
                            aria-label={__('Loading')}
                            className={cn(
                                'animate-spin',
                                'self-center',
                                'size-4',
                            )}
                        />
                    )}
                    {custom.error && (
                        <p
                            className={cn('text-destructive', 'text-xs')}
                            role="alert"
                        >
                            {custom.error}
                        </p>
                    )}
                    <input
                        accept="image/jpeg,image/png,image/webp"
                        aria-hidden
                        className={cn('hidden')}
                        ref={picker}
                        tabIndex={-1}
                        type="file"
                        onChange={(e) => {
                            const file = e.target.files?.[0];
                            e.target.value = '';
                            if (file) custom.onAdd(file);
                        }}
                    />
                </>
            )}
        </div>
    );
}
