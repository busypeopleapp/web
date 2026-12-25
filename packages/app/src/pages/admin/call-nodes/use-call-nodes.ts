import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { describeError } from '@busypeople/lib/error/describe';
import { isLastPage } from '@busypeople/lib/http/content-range';
import type {
    CallnodesKeyOutput,
    CallnodesNodeOutput,
} from '@busypeople/server/client/api';
import useAPI from '@busypeople/ui/hooks/api/use';
import useLogger from '@busypeople/ui/hooks/logger/use';

/** The nodes are read again this often, while the page is seen. */
const POLL_MS = 5_000;
const PAGE_SIZE = 50;

/**
 * The nodes of the calls (every page of them: draining one depends on all
 * the others) and the state of the keys, read again every 5 seconds while
 * the page is seen. A read that fails keeps what was known: `stale`.
 */
export function useCallNodes() {
    const { calls: api } = useAPI();
    const { getLogger } = useLogger();
    const logger = useMemo(
        () => getLogger('@busypeople/app/pages/admin/call-nodes:useCallNodes'),
        [getLogger],
    );
    const [nodes, setNodes] = useState<CallnodesNodeOutput[] | null>(null);
    const [keys, setKeys] = useState<CallnodesKeyOutput[] | null>(null);
    const [stale, setStale] = useState(false);
    // A read started before a change gives what was before it: dropped.
    const round = useRef(0);
    // Moves after each read, whatever it gave: the next one is planned.
    const [reads, setReads] = useState(0);

    const read = useCallback(async () => {
        const mine = ++round.current;
        const readNodes = async () => {
            const all = new Map<string, CallnodesNodeOutput>();
            for (let offset = 0; ;) {
                const res = await api.callsNodesGet(
                    `items=${offset}-${offset + PAGE_SIZE - 1}`,
                );
                const { list } = res.data;
                for (const node of list) all.set(node.id, node);
                offset += list.length;
                if (isLastPage(res, list.length, PAGE_SIZE)) break;
            }
            return [...all.values()];
        };
        const [gotNodes, gotKeys] = await Promise.allSettled([
            readNodes(),
            api.callsKeysGet(),
        ]);
        if (mine !== round.current) return;
        if (gotNodes.status === 'fulfilled') setNodes(gotNodes.value);
        if (gotKeys.status === 'fulfilled') setKeys(gotKeys.value.data.list);
        for (const got of [gotNodes, gotKeys]) {
            if (got.status === 'rejected') {
                logger.debug(
                    'could not read the call nodes',
                    describeError(got.reason),
                );
            }
        }
        setStale(
            gotNodes.status === 'rejected' || gotKeys.status === 'rejected',
        );
        setReads((n) => n + 1);
    }, [api, logger]);

    useEffect(() => {
        void read();
        const onVisible = () => {
            if (!document.hidden) void read();
        };
        document.addEventListener('visibilitychange', onVisible);
        return () =>
            document.removeEventListener('visibilitychange', onVisible);
    }, [read]);
    useEffect(() => {
        // Hidden: read again once seen.
        const timer = setTimeout(() => {
            if (!document.hidden) void read();
        }, POLL_MS);
        return () => clearTimeout(timer);
    }, [read, /* effect dep */ reads]);

    /** A node as a route returned it: shown at once, then all read again. */
    const put = useCallback(
        (node: CallnodesNodeOutput) => {
            setNodes((all) =>
                all?.some((n) => n.id === node.id)
                    ? all.map((n) => (n.id === node.id ? node : n))
                    : [...(all ?? []), node],
            );
            void read();
        },
        [read],
    );
    const remove = useCallback(
        (id: string) => {
            setNodes((all) => all?.filter((n) => n.id !== id) ?? null);
            void read();
        },
        [read],
    );

    return { keys, nodes, put, refresh: read, remove, stale };
}
