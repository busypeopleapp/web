import { useSearchParams } from 'react-router';

import { isDocumentStatus } from '@busypeople/lib/documents/properties';

/** The list's filters, kept in the address: status, labels, reviewer. */
export function useDocumentFilters() {
    const [params, setParams] = useSearchParams();
    const status = params.get('status');
    const filters = {
        /** A label filter expression. */
        labels: params.get('labels'),
        reviewer: params.get('reviewer'),
        status: isDocumentStatus(status) ? status : null,
    };
    const set = (key: keyof typeof filters, value: null | string) =>
        setParams(
            (current) => {
                const next = new URLSearchParams(current);
                if (value) next.set(key, value);
                else next.delete(key);
                return next;
            },
            { replace: true },
        );
    const active = !!(filters.reviewer || filters.status || filters.labels);
    const clear = () => setParams(new URLSearchParams(), { replace: true });
    return { active, clear, filters, set };
}
