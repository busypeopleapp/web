import brightRoom from '@busypeople/ui/assets/call-backgrounds/bright-room.webp?url';
import jungle from '@busypeople/ui/assets/call-backgrounds/jungle.webp?url';
import officeShelves from '@busypeople/ui/assets/call-backgrounds/office-shelves.webp?url';
import pixelRoom from '@busypeople/ui/assets/call-backgrounds/pixel-room.webp?url';
import warmBokeh from '@busypeople/ui/assets/call-backgrounds/warm-bokeh.webp?url';

/** One of the app's own call backgrounds, bundled with it. */
export interface IBuiltinBackground {
    /** Kept in the user's choices: stable across versions. */
    id: string;
    /** The image, served by the app. */
    url: string;
}

/** The app's call backgrounds, in the picker's order. */
export const BUILTIN_BACKGROUNDS: IBuiltinBackground[] = [
    { id: 'office-shelves', url: officeShelves },
    { id: 'bright-room', url: brightRoom },
    { id: 'warm-bokeh', url: warmBokeh },
    { id: 'jungle', url: jungle },
    { id: 'pixel-room', url: pixelRoom },
];

/** A built-in background by id, if it (still) exists. */
export function builtinBackground(id: string): IBuiltinBackground | undefined {
    return BUILTIN_BACKGROUNDS.find((b) => b.id === id);
}
