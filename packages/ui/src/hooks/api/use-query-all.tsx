import {
    type DependencyList,
    useEffect,
    useMemo,
    useRef,
    useState,
} from 'react';

import { isLastPage } from '@busypeople/lib/http/content-range';
import useLogger from '@busypeople/ui/hooks/logger/use';

const PAGE_SIZE = 50;

interface IUseAPIQueryAllResult<T> {
    error: Error | null;
    items: T[];
    loading: boolean;
}

/**
 * Eagerly fetches all pages of a paginated API endpoint and returns
 * the accumulated `list` items.
 *
 * Uses HTTP `Range` headers (`items=0-49`, `items=50-99`, ...) and
 * stops at the last page (see `isLastPage`): a `200`, or a `Content-Range`
 * reaching its total (`items 50-99/100`), never asking past it.
 *
 * @param fetcher  - Function that calls the API with a range string.
 * @param deps     - React dependency list. When deps change, fetching restarts.
 * @param name     - Logger name, to tell which query a log line comes from.
 */
const useAPIQueryAll = <T,>(
    fetcher: (
        range: string,
    ) => Promise<{ data: { list: T[] }; headers?: unknown; status: number }>,
    deps: DependencyList,
    name = '@busypeople/ui/hooks/api:useAPIQueryAll',
): IUseAPIQueryAllResult<T> => {
    const [items, setItems] = useState<T[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<Error | null>(null);
    const cancelledRef = useRef(false);
    const { getLogger } = useLogger();
    const logger = useMemo(() => getLogger(name), [getLogger, name]);
    const fetchedRef = useRef(false);

    useEffect(() => {
        cancelledRef.current = false;
        if (fetchedRef.current) {
            logger.debug('dependencies changed, refetching all pages');
        } else {
            logger.trace('fetching all pages');
        }
        fetchedRef.current = true;
        setLoading(true);
        setError(null);
        setItems([]);

        const fetchAll = async () => {
            const accumulated: T[] = [];
            let offset = 0;

            while (true) {
                if (cancelledRef.current) return;
                const range = `items=${offset}-${offset + PAGE_SIZE - 1}`;
                logger.trace('fetching page', { range });
                const res = await fetcher(range);
                const list = res.data.list;
                accumulated.push(...list);
                offset += list.length;
                if (isLastPage(res, list.length, PAGE_SIZE)) break;
            }

            if (cancelledRef.current) {
                logger.trace('result discarded, dependencies changed');
                return;
            }
            logger.trace('fetched all pages', { count: accumulated.length });
            setItems(accumulated);
        };

        fetchAll()
            .catch((err: Error) => {
                if (cancelledRef.current) return;
                logger.debug('fetch failed', { message: err.message });
                setError(err);
            })
            .finally(() => {
                if (!cancelledRef.current) setLoading(false);
            });

        return () => {
            cancelledRef.current = true;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, deps);

    return { error, items, loading };
};

export default useAPIQueryAll;
