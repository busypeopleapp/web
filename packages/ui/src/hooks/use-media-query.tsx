import * as React from 'react';

/**
 * Whether the window matches a CSS media query (`(max-width: 767px)`…),
 * kept in step as the window changes. False until mounted, and where
 * `matchMedia` is missing.
 */
export function useMediaQuery(query: string): boolean {
    const subscribe = React.useCallback(
        (onChange: () => void) => {
            if (typeof window === 'undefined' || !window.matchMedia) {
                return () => {};
            }
            const mql = window.matchMedia(query);
            mql.addEventListener('change', onChange);
            return () => mql.removeEventListener('change', onChange);
        },
        [query],
    );
    return React.useSyncExternalStore(
        subscribe,
        () =>
            typeof window !== 'undefined' &&
            !!window.matchMedia &&
            window.matchMedia(query).matches,
        () => false,
    );
}
