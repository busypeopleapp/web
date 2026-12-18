/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Debounce ensures that a function is called only once in a given delay.
 * @param name          - Name of the debounced function, only one call with this name will be made.
 * @param fn            - Function to debounce.
 * @param timeoutMS     - Delay in milliseconds.
 * @param signal        - Optional AbortSignal to cancel the pending call.
 */
const bounced: Record<string, [() => any, ReturnType<typeof setTimeout>]> = {};
export default function debounce(
    name: string,
    fn: () => any,
    timeoutMS: number,
    signal?: AbortSignal,
) {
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
}
