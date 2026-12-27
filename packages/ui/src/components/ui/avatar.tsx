import * as React from 'react';

import { colorIndexOf, initialsOf } from '@busypeople/lib/strings/initials';
import { avatarVariants } from '@busypeople/ui/lib/avatar';
import { cn } from '@busypeople/ui/lib/utils';

import { type VariantProps } from 'class-variance-authority';
import { Avatar as AvatarPrimitive } from 'radix-ui';

/**
 * Background and text colors of the initials, picked from the name so the
 * same person always gets the same color.
 */
const TONES = [
    cn('bg-red-500/20', 'dark:text-red-300', 'text-red-700'),
    cn('bg-orange-500/20', 'dark:text-orange-300', 'text-orange-700'),
    cn('bg-amber-500/20', 'dark:text-amber-300', 'text-amber-700'),
    cn('bg-lime-500/20', 'dark:text-lime-300', 'text-lime-700'),
    cn('bg-emerald-500/20', 'dark:text-emerald-300', 'text-emerald-700'),
    cn('bg-cyan-500/20', 'dark:text-cyan-300', 'text-cyan-700'),
    cn('bg-blue-500/20', 'dark:text-blue-300', 'text-blue-700'),
    cn('bg-violet-500/20', 'dark:text-violet-300', 'text-violet-700'),
    cn('bg-fuchsia-500/20', 'dark:text-fuchsia-300', 'text-fuchsia-700'),
    cn('bg-pink-500/20', 'dark:text-pink-300', 'text-pink-700'),
];

interface IAvatarProps
    extends
        Omit<React.ComponentProps<typeof AvatarPrimitive.Root>, 'children'>,
        VariantProps<typeof avatarVariants> {
    /**
     * What picks the initials' color, so a person keeps it everywhere: their
     * user id. The name by default.
     */
    colorKey?: string;
    /**
     * Name of the person, for the initials and the accessible label (also
     * the default `title`).
     */
    name: string;
    /**
     * The picture's background color (`picture.color`): behind the image
     * while it loads, and behind the initials when it can't be shown.
     */
    pictureColor?: null | string;
    /** What the picture's server is told of the page asking for it. */
    referrerPolicy?: React.HTMLAttributeReferrerPolicy;
    /**
     * Picture URL. While it loads, or when it fails or is missing, the
     * initials are shown.
     */
    src?: string;
}

/**
 * A round avatar for a person: their picture when `src` is given and loads,
 * otherwise their initials ("Ada Lovelace" → "AL"), on the picture's color
 * when it has one, else on a color picked from `colorKey` (their user id).
 * Built on Radix UI's Avatar.
 *
 * @defaultValue size — `'default'`
 */
function Avatar({
    className,
    colorKey,
    name,
    pictureColor,
    referrerPolicy,
    size,
    src,
    style,
    title,
    ...props
}: IAvatarProps) {
    const initials = initialsOf(name);
    return (
        <AvatarPrimitive.Root
            aria-label={name}
            className={cn(avatarVariants({ size }), className)}
            data-slot="avatar"
            role="img"
            // The picture's color, behind it while it loads.
            style={
                pictureColor
                    ? { backgroundColor: pictureColor, ...style }
                    : style
            }
            title={title ?? name}
            {...props}
        >
            {src && (
                <AvatarPrimitive.Image
                    alt=""
                    className={cn('aspect-square', 'object-cover', 'size-full')}
                    data-slot="avatar-image"
                    referrerPolicy={referrerPolicy}
                    src={src}
                />
            )}
            <AvatarPrimitive.Fallback
                aria-hidden
                className={cn(
                    'flex',
                    'font-medium',
                    'items-center',
                    'justify-center',
                    'size-full',

                    pictureColor
                        ? 'text-white'
                        : initials
                          ? TONES[colorIndexOf(colorKey ?? name, TONES.length)]
                          : ['bg-muted', 'text-muted-foreground'],
                )}
                data-slot="avatar-fallback"
            >
                {initials || '?'}
            </AvatarPrimitive.Fallback>
        </AvatarPrimitive.Root>
    );
}

export { Avatar, type IAvatarProps };
