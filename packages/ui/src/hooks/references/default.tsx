import type { IReferencesValue } from '@busypeople/ui/hooks/references/context';

/** Outside a `ReferencesProvider`: nothing resolved, nothing linked. */
export default {
    active: false,
    get: () => undefined,
    hidden: false,
    href: () => null,
    linkComponent: null,
    openPage: () => undefined,
    pageOf: () => null,
    refresh: () => undefined,
    request: () => undefined,
    version: 0,
} as IReferencesValue;
