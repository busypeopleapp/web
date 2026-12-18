import * as React from 'react';

import { initialsOf } from '@busypeople/lib/strings/initials';
import { Avatar, type IAvatarProps } from '@busypeople/ui/components/avatar';
import useAvatarURL, {
    isAvatarCached,
} from '@busypeople/ui/hooks/members/use-avatar-url';
import useWorkspaceSettings from '@busypeople/ui/hooks/workspace-settings/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { avatarVariants } from '@busypeople/ui/lib/avatar';
import { cn } from '@busypeople/ui/lib/utils';

import { LoaderCircle } from 'lucide-react';

/** A member's picture, as the server gives it. */
export interface IMemberPicture {
    /** Its background color, readable in both themes. */
    color: string;
    /** Its file: a new id, new bytes. */
    id: string;
}

/** The avatars' widths, in CSS px, by size (for the rendition). */
const WIDTHS = { default: 32, lg: 40, sm: 24, xl: 64 } as const;

interface IMemberPictureProps extends Omit<
    IAvatarProps,
    'pictureColor' | 'src'
> {
    /**
     * An integration's bot: its logo instead of a picture (its initials
     * without one), on a rounded square rather than a circle.
     */
    bot?: null | { logo_url: null | string };
    /** The member's picture; none (or pictures off): their initials. */
    picture?: IMemberPicture | null;
    /** Its width in CSS px, when a class sets it (else its size's). */
    width?: number;
}

/**
 * A member's avatar with their picture: on the picture's color first, the
 * initials faint under a spinner while it downloads, then the picture
 * fading in as they fade out. Already downloaded: shown at once. No
 * picture, the workspace without pictures, or a picture that can't be
 * downloaded: their initials. A bot: its logo, on a rounded square.
 */
export function MemberPicture({
    bot,
    className,
    colorKey,
    name,
    picture,
    size,
    title,
    width: given,
    ...props
}: IMemberPictureProps) {
    const { memberPictures } = useWorkspaceSettings();
    const { workspace } = useWorkspace();
    const shown = memberPictures ? picture : null;
    const width = given ?? WIDTHS[size ?? 'default'];
    const { failed, url } = useAvatarURL(shown?.id, width);
    // Downloaded before this one showed: no transition.
    const [instant] = React.useState(
        () => !!shown && isAvatarCached(workspace?.id, shown.id, width),
    );
    const [decoded, setDecoded] = React.useState<null | string>(null);

    // A bot's logo, served by the API: shown whatever the workspace says
    // of the members' pictures.
    if (bot) {
        return (
            <Avatar
                className={cn('rounded-md', className)}
                colorKey={colorKey}
                data-bot
                name={name}
                size={size}
                src={bot.logo_url ?? undefined}
                title={title}
                {...props}
            />
        );
    }

    if (!shown || failed) {
        return (
            <Avatar
                className={className}
                colorKey={colorKey}
                name={name}
                pictureColor={shown?.color}
                size={size}
                title={title}
                {...props}
            />
        );
    }

    const ready = !!url && (instant || decoded === url);
    const fade = instant
        ? 'transition-none'
        : cn('duration-300', 'transition-opacity');
    return (
        <span
            aria-label={name}
            className={cn(avatarVariants({ size }), className)}
            data-slot="member-picture"
            data-state={ready ? 'loaded' : 'loading'}
            role="img"
            style={{ backgroundColor: shown.color }}
            title={title ?? name}
            {...props}
        >
            {/* The initials, faint while it loads, gone once it shows. */}
            <span
                aria-hidden
                className={cn(
                    'absolute',
                    'flex',
                    'font-medium',
                    'inset-0',
                    'items-center',
                    'justify-center',
                    'text-white',

                    fade,
                    ready ? 'opacity-0' : 'opacity-40',
                )}
            >
                {initialsOf(name) || '?'}
            </span>
            {!ready && (
                <LoaderCircle
                    aria-hidden
                    className={cn(
                        'absolute',
                        'animate-spin',
                        'inset-0',
                        'm-auto',
                        'motion-reduce:animate-none',
                        'size-1/2',
                        'text-white',
                    )}
                    data-slot="member-picture-loading"
                />
            )}
            {url && (
                <img
                    alt=""
                    className={cn(
                        'absolute',
                        'inset-0',
                        'object-cover',
                        'size-full',

                        fade,
                        ready ? 'opacity-100' : 'opacity-0',
                    )}
                    data-slot="member-picture-image"
                    key={url}
                    src={url}
                    onLoad={() => setDecoded(url)}
                />
            )}
        </span>
    );
}
