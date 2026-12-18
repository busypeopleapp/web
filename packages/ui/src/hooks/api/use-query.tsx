import {
    type DependencyList,
    useEffect,
    useMemo,
    useRef,
    useState,
} from 'react';

import useLogger from '@busypeople/ui/hooks/logger/use';

export interface IUseAPIQueryResult<T> {
    data: T | null;
    error: Error | null;
    loading: boolean;
}

/**
 * Fetches once, and again whenever `deps` change.
 *
 * The request itself is logged by the API client. This hook only logs at
 * `trace` (fetch started, result kept or discarded) and `debug` (refetch
 * after a dependency change, failure).
 *
 * @param fetcher - Function that calls the API.
 * @param deps    - React dependency list. When deps change, the hook refetches.
 * @param name    - Logger name, to tell which query a log line comes from.
 */
const useAPIQuery = <T,>(
    fetcher: () => Promise<{ data: T }>,
    deps: DependencyList,
    name = '@busypeople/ui/hooks/api:useAPIQuery',
): IUseAPIQueryResult<T> => {
    const [data, setData] = useState<T | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<Error | null>(null);
    const { getLogger } = useLogger();
    const logger = useMemo(() => getLogger(name), [getLogger, name]);
    const fetchedRef = useRef(false);

    useEffect(() => {
        let cancelled = false;
        if (fetchedRef.current) {
            logger.debug('dependencies changed, refetching');
        } else {
            logger.trace('fetching');
        }
        fetchedRef.current = true;
        setLoading(true);
        // A new fetch starts clean: do not keep the error of a previous one.
        setError(null);
        fetcher()
            .then((res) => {
                if (cancelled) {
                    logger.trace('result discarded, dependencies changed');
                    return;
                }
                logger.trace('fetched');
                setData(res.data);
            })
            .catch((err: Error) => {
                if (cancelled) return;
                logger.debug('fetch failed', { message: err.message });
                setError(err);
            })
            .finally(() => {
                if (!cancelled) setLoading(false);
            });
        return () => {
            cancelled = true;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, deps);

    return { data, error, loading };
};

export default useAPIQuery;
