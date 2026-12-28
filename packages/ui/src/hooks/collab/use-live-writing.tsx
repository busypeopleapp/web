import { useEffect, useState } from 'react';

import { describeError } from '@busypeople/lib/error/describe';
import type { DocumentsDocumentDetailsOutputLive as LiveWriting } from '@busypeople/server/client/api';
import useAPI from '@busypeople/ui/hooks/api/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useRealtime from '@busypeople/ui/hooks/realtime/use';
import useBurst from '@busypeople/ui/hooks/realtime/use-burst';
import useMissedChanges from '@busypeople/ui/hooks/realtime/use-missed-changes';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';

/** Read again a bit after it expires: clocks differ, and the server ends it. */
const EXPIRY_MARGIN_MS = 15_000;

/** The longest wait: a timer set beyond 2^31 ms fires at once. */
const MAX_WAIT_MS = 60 * 60 * 1000;

/**
 * Whether an integration writes a page live: `known` as the page was read,
 * then kept up as it starts and ends. Without `known` (a description, an
 * older server): never.
 */
export default function useLiveWriting(
    documentId: string,
    known: LiveWriting | null | undefined,
): LiveWriting | null {
    const { documents: api } = useAPI();
    const { workspace } = useWorkspace();
    const { subscribe } = useRealtime();
    const { getLogger } = useLogger();
    const workspaceId = workspace?.id;
    const followed = known !== undefined;
    const [live, setLive] = useState<LiveWriting | null>(known ?? null);
    // The page read again: what it says now.
    useEffect(() => setLive(known ?? null), [known]);

    const read = useBurst(() => {
        if (!workspaceId || !followed) return;
        api.documentsDocumentIdGet(workspaceId, documentId).then(
            ({ data }) => setLive(data.live ?? null),
            (err: unknown) =>
                getLogger('@busypeople/ui/hooks/collab:live').debug(
                    'could not read whether a page is written live',
                    describeError(err),
                ),
        );
    });
    useMissedChanges(read);

    const writing = !!live;
    useEffect(() => {
        if (!workspaceId || !followed) return;
        return subscribe((frame) => {
            const event = frame.data as
                undefined | { data?: { document?: string }; type?: string };
            if (
                frame.type !== 'document.event' ||
                event?.data?.document !== documentId
            ) {
                return;
            }
            if (event.type === 'live.ended') read();
            // Known already: each save only pushes its end back.
            else if (event.type === 'live.saved' && !writing) read();
        });
    }, [documentId, followed, read, subscribe, workspaceId, writing]);

    // Its end not heard of (no live updates): looked for.
    const expires = live?.expires_at;
    useEffect(() => {
        if (!expires) return;
        const left = Date.parse(expires) - Date.now();
        const wait = Number.isFinite(left)
            ? Math.min(MAX_WAIT_MS, Math.max(0, left))
            : 0;
        const timer = setTimeout(read, wait + EXPIRY_MARGIN_MS);
        return () => clearTimeout(timer);
    }, [expires, read]);

    return live;
}
