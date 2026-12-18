import { createContext } from 'react';

/** The pages' header: compact (slim) or full, as chosen on this device. */
export interface IHeaderContextValue {
    /** The slim header: the breadcrumb and the actions on one line. */
    compact: boolean;
    /** Chooses it for every page, and keeps it on this device. */
    setCompact: (compact: boolean) => void;
}

/** Without a provider: the full header, and a choice that isn't kept. */
export const HeaderContext = createContext<IHeaderContextValue>({
    compact: false,
    setCompact: () => undefined,
});
HeaderContext.displayName = '@busypeople/ui/header';

/** Where the choice is kept: absent for the full header. */
export const STORAGE_KEY = 'ui-header';
