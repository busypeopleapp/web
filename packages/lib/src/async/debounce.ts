/* eslint-disable @typescript-eslint/no-explicit-any */

/**
 * Calls `fn` once `timeoutMS` passed without another call of the same name:
 * a call with a name already waiting replaces it.
 *
 * @param name - Name of the debounced function, only one call with this name will be made.
 * @param fn - Function to debounce.
 * @param timeoutMS - Delay in milliseconds.
 * @param signal - Optional AbortSignal to cancel the pending call.
 */
export type Debounce = (
    name: string,
    fn: () => any,
    timeoutMS: number,
    signal?: AbortSignal,
) => void;

/**
 * A debouncer of its own: its names never meet another's. What can run
 * several times at once in a page (a provider, in each workspace's tree of
 * the desktop app) makes one per instance, rather than the shared
 * {@link debounce}, where the same name in two of them cancels the first.
 */
export function createDebounce(): Debounce {
    const bounced: Record<string, [() => any, ReturnType<typeof setTimeout>]> =
        {};
    return (name, fn, timeoutMS, signal) => {
        if (signal?.aborted) {
            return;
        }

        if (bounced[name]) {
            clearTimeout(bounced[name][1]);
        }

        const timer = setTimeout(() => {
            delete bounced[name];
            if (!signal?.aborted) {
                fn();
            }
        }, timeoutMS);

        signal?.addEventListener(
            'abort',
            () => {
                clearTimeout(timer);
                if (bounced[name]?.[1] === timer) {
                    delete bounced[name];
                }
            },
            { once: true },
        );

        bounced[name] = [fn, timer];
    };
}

/**
 * Debounce ensures that a function is called only once in a given delay,
 * names shared by the whole page: give names unique to what calls it (an
 * item's id), or use {@link createDebounce}.
 */
const debounce: Debounce = createDebounce();

export default debounce;
