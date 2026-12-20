/** How long without input makes the user idle, by default: 5 minutes. */
export const IDLE_AFTER = 5 * 60_000;

/**
 * Where the watcher hears what the user does (the app state of
 * `@busypeople/ui/hooks/transport`): `activity` for an input, `hidden`
 * and `visible` when the app goes to the background and comes back.
 */
export interface IIdleSource {
    on(
        event: 'activity' | 'hidden' | 'visible',
        listener: () => void,
    ): () => void;
    /** Whether the app is shown now. */
    visible(): boolean;
}

/** How `watchIdle` decides. */
export interface IWatchIdleOptions {
    /** How long without input makes the user idle, in ms; `IDLE_AFTER`. */
    after?: number;
    /**
     * Hidden makes the user idle at once (the mobile apps, whose timers
     * stop in the background), already hidden at the start too. Unset, as for a page: a hidden tab is idle
     * only once the countdown ends, the user may be in another window.
     */
    whenHidden?: boolean;
}

/**
 * Tells when the user is idle on this app, and when they are back, once
 * for each change. Idle after `after` ms without input, shown or not (a
 * hidden app gets none, so hidden that long is idle too), or at once when
 * hidden with `whenHidden`; active again at the first input, or when shown
 * again. Starts active, or idle with `whenHidden` when already hidden
 * (`onChange(true)` then comes before it returns). Returns the function
 * that stops watching.
 *
 * @param source - Where it hears inputs and visibility.
 * @param onChange - Called with `true` when the user becomes idle, `false`
 * when they are back.
 * @param options - The countdown, and whether hidden is idle at once.
 */
export function watchIdle(
    source: IIdleSource,
    onChange: (idle: boolean) => void,
    { after = IDLE_AFTER, whenHidden = false }: IWatchIdleOptions = {},
): () => void {
    let idle = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const become = (next: boolean) => {
        if (idle === next) return;
        idle = next;
        onChange(next);
    };
    // The countdown, again from now.
    const arm = () => {
        clearTimeout(timer);
        timer = setTimeout(() => become(true), after);
    };
    const back = () => {
        become(false);
        arm();
    };

    if (whenHidden && !source.visible()) {
        // Made in the background (a new session…): idle from the start,
        // no countdown until shown.
        become(true);
    } else {
        arm();
    }
    const stops = [
        source.on('activity', back),
        // Shown again: back, even before an input.
        source.on('visible', back),
    ];
    if (whenHidden) {
        stops.push(
            source.on('hidden', () => {
                clearTimeout(timer);
                become(true);
            }),
        );
    }
    return () => {
        clearTimeout(timer);
        for (const stop of stops) stop();
    };
}
