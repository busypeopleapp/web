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
    /**
     * Reads the loaded pages again, the items staying in place meanwhile:
     * no reset, `resetKey` doesn't change. A failure keeps them as they are.
     */
    refresh: () => void;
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
    /** Changes at each reset: an answer to the former dependencies is dropped. */
    const roundRef = useRef(0);
    /** A refresh asked for while a page was loading: done after it. */
    const refreshRef = useRef(false);
    /** Whether the sentinel element is currently intersecting the viewport. */
    const visibleRef = useRef(false);
    /** The sentinel DOM element observed for infinite-scroll triggering. */
    const sentinelElRef = useRef<HTMLElement | null>(null);
    /** Active IntersectionObserver instance, disconnected on cleanup or re-observe. */
    const observerRef = useRef<IntersectionObserver | null>(null);

    const fetchPage = useCallback(
        (offset: number, append: boolean) => {
            if (loadingRef.current || (append && doneRef.current)) return;
            const round = roundRef.current;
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
                    if (roundRef.current !== round) return;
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
                    if (roundRef.current !== round) return;
                    logger.debug('fetch failed', {
                        message: err.message,
                        range,
                    });
                    setError(err);
                    doneRef.current = true;
                    setDone(true);
                })
                .finally(() => {
                    if (roundRef.current !== round) return;
                    loadingRef.current = false;
                    setLoading(false);
                });
        },
        // eslint-disable-next-line react-hooks/exhaustive-deps
        deps,
    );

    const refresh = useCallback(() => {
        if (loadingRef.current) {
            refreshRef.current = true;
            return;
        }
        refreshRef.current = false;
        const round = roundRef.current;
        const loaded = offsetRef.current;
        const complete = doneRef.current;
        loadingRef.current = true;
        setLoading(true);
        // One page after the other, as many as loaded (the server limits
        // the size of a range); to the end when all of them were.
        const read = async () => {
            let list: D['list'] = [];
            for (;;) {
                const from = list.length;
                const res = await fetcher(
                    `items=${from}-${from + pageSize - 1}`,
                );
                if (roundRef.current !== round) return;
                const page = res.data.list;
                list = [...list, ...page];
                const last = isLastPage(res, page.length, pageSize);
                if (!last && (complete || list.length < loaded)) continue;
                logger.trace('refreshed', { count: list.length, last });
                setItems(list);
                setData(res.data);
                setError(null);
                offsetRef.current = list.length;
                setTotal(
                    contentRange(res.headers)?.total ??
                        (last ? list.length : null),
                );
                doneRef.current = last;
                setDone(last);
                return;
            }
        };
        read()
            .catch((err: Error) => {
                logger.debug('refresh failed', { message: err.message });
            })
            .finally(() => {
                if (roundRef.current !== round) return;
                loadingRef.current = false;
                setLoading(false);
            });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, deps);

    const [resetKey, setResetKey] = useState(0);
    const fetchedRef = useRef(false);

    // Reset when deps change
    useEffect(() => {
        if (fetchedRef.current) {
            logger.debug('dependencies changed, resetting pagination');
        }
        fetchedRef.current = true;
        roundRef.current += 1;
        loadingRef.current = false;
        refreshRef.current = false;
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

    // When loading finishes: the refresh asked for meanwhile, or the next page
    // while the sentinel is still visible.
    useEffect(() => {
        if (loading) return;
        if (refreshRef.current) {
            refresh();
        } else if (!done && visibleRef.current) {
            fetchPage(offsetRef.current, true);
        }
    }, [loading, done, fetchPage, refresh]);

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

    return {
        data,
        done,
        error,
        items,
        loading,
        refresh,
        resetKey,
        sentinelRef,
        total,
    };
};

export default useAPIQueryPaginated;
