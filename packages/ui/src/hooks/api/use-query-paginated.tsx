import {
    type DependencyList,
    type RefCallback,
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
} from 'react';

import { contentRange, isLastPage } from '@busypeople/lib/http/content-range';
import useLogger from '@busypeople/ui/hooks/logger/use';

/** Return value of {@link useAPIQueryPaginated}. */
interface IUseAPIQueryPaginatedResult<D extends { list: unknown[] }> {
    /** Full response data from the last fetched page, or `null` before the first response. */
    data: D | null;
    /** Whether all pages have been loaded (or an error occurred). */
    done: boolean;
    /** Error from the last failed fetch, if any. */
    error: Error | null;
    /** Accumulated items across all fetched pages. */
    items: D['list'];
    /** Whether a page is currently being fetched. */
    loading: boolean;
    /** Increments when deps change. Use as `key` to reset scroll position. */
    resetKey: number;
    /** Attach to an element at the bottom of your list to trigger loading the next page. */
    sentinelRef: RefCallback<HTMLElement>;
    /**
     * How many items match in all, from the response's `Content-Range`
     * (`items 0-19/40`); null until known.
     */
    total: null | number;
}

/**
 * Hook for infinite-scroll pagination against a paginated API route.
 *
 * Fetches pages using HTTP `Range` headers (`items=0-9`, `items=10-19`, ...),
 * accumulates `list` items, and loads the next page when a sentinel element
 * becomes visible via `IntersectionObserver`.
 *
 * Pagination stops when:
 * - The response status is `200` (complete).
 * - A page's `Content-Range` reaches its total (`items 50-99/100`): no
 *   range past it is asked for (see `isLastPage`).
 * - Without a total, a page returns fewer items than `pageSize`.
 * - An error occurs.
 *
 * @param fetcher  - Function that calls the API with a range string. Must return `{ data: D; status: number }`.
 * @param pageSize - Number of items per page.
 * @param deps     - React dependency list. When deps change, pagination resets.
 * @param name     - Logger name, to tell which query a log line comes from.
 *
 * @typeParam D - Response data type, must contain a `list` array. Additional fields are accessible via `data`.
 */
const useAPIQueryPaginated = <D extends { list: unknown[] }>(
    fetcher: (
        range: string,
    ) => Promise<{ data: D; headers?: unknown; status: number }>,
    pageSize: number,
    deps: DependencyList,
    name = '@busypeople/ui/hooks/api:useAPIQueryPaginated',
): IUseAPIQueryPaginatedResult<D> => {
    const { getLogger } = useLogger();
    const logger = useMemo(() => getLogger(name), [getLogger, name]);
    const [items, setItems] = useState<D['list']>([]);
    const [data, setData] = useState<D | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<Error | null>(null);
    const [done, setDone] = useState(false);
    const [total, setTotal] = useState<null | number>(null);

    /** Next item offset for the upcoming page fetch. */
    const offsetRef = useRef(0);
    /** Guards against concurrent fetches — true while a request is in-flight. */
    const loadingRef = useRef(false);
    /**
     * The last page is in: set with it, before `done` renders, so the
     * observer can't ask for a page past the end meanwhile (Safari tells it
     * later than Chromium does).
     */
    const doneRef = useRef(false);
    /** Whether the sentinel element is currently intersecting the viewport. */
    const visibleRef = useRef(false);
    /** The sentinel DOM element observed for infinite-scroll triggering. */
    const sentinelElRef = useRef<HTMLElement | null>(null);
    /** Active IntersectionObserver instance, disconnected on cleanup or re-observe. */
    const observerRef = useRef<IntersectionObserver | null>(null);

    const fetchPage = useCallback(
        (offset: number, append: boolean) => {
            if (loadingRef.current || (append && doneRef.current)) return;
            loadingRef.current = true;
            setLoading(true);
            const range = `items=${offset}-${offset + pageSize - 1}`;
            if (append) {
                logger.debug('loading next page', { range });
            } else {
                logger.trace('fetching first page', { range });
            }
            fetcher(range)
                .then((res) => {
                    const list = res.data.list;
                    const last = isLastPage(res, list.length, pageSize);
                    logger.trace('page fetched', {
                        count: list.length,
                        last,
                        range,
                    });
                    setItems((prev) => (append ? [...prev, ...list] : list));
                    setData(res.data);
                    offsetRef.current = offset + list.length;
                    // Complete (200): all of them are here.
                    setTotal(
                        contentRange(res.headers)?.total ??
                            (last ? offset + list.length : null),
                    );
                    if (last) {
                        doneRef.current = true;
                        setDone(true);
                    }
                })
                .catch((err: Error) => {
                    logger.debug('fetch failed', {
                        message: err.message,
                        range,
                    });
                    setError(err);
                    doneRef.current = true;
                    setDone(true);
                })
                .finally(() => {
                    loadingRef.current = false;
                    setLoading(false);
                });
        },
        // eslint-disable-next-line react-hooks/exhaustive-deps
        deps,
    );

    const [resetKey, setResetKey] = useState(0);
    const fetchedRef = useRef(false);

    // Reset when deps change
    useEffect(() => {
        if (fetchedRef.current) {
            logger.debug('dependencies changed, resetting pagination');
        }
        fetchedRef.current = true;
        offsetRef.current = 0;
        visibleRef.current = false;
        doneRef.current = false;
        setItems([]);
        setData(null);
        setDone(false);
        setError(null);
        setTotal(null);
        setResetKey((k) => k + 1);
        fetchPage(0, false);
    }, [fetchPage, logger]);

    // When loading finishes and sentinel is still visible, fetch next page
    useEffect(() => {
        if (!loading && !done && visibleRef.current) {
            fetchPage(offsetRef.current, true);
        }
    }, [loading, done, fetchPage]);

    const sentinelRef: RefCallback<HTMLElement> = useCallback(
        (node) => {
            if (observerRef.current) {
                observerRef.current.disconnect();
                observerRef.current = null;
            }
            sentinelElRef.current = node;
            if (!node) return;
            const observer = new IntersectionObserver(
                (entries) => {
                    visibleRef.current = entries[0].isIntersecting;
                    if (
                        entries[0].isIntersecting &&
                        !loadingRef.current &&
                        !doneRef.current
                    ) {
                        fetchPage(offsetRef.current, true);
                    }
                },
                { threshold: 0 },
            );
            observer.observe(node);
            observerRef.current = observer;
        },
        [fetchPage],
    );

    return { data, done, error, items, loading, resetKey, sentinelRef, total };
};

export default useAPIQueryPaginated;
