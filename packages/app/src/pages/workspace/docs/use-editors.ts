import { useEffect, useState } from 'react';

import { describeError } from '@busypeople/lib/error/describe';
import useAPI from '@busypeople/ui/hooks/api/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useRealtime from '@busypeople/ui/hooks/realtime/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { documentClientId } from '@busypeople/ui/lib/collab-client';

/**
 * How often the user says again they have the page open: the server
 * forgets them after 45 seconds. The list is read again as often, for
 * those it forgot.
 */
const KEEP_MS = 30_000;

/** A `document.editors` frame's data. */
interface IEditorsFrame {
    document?: string;
    editors?: string[];
}

/**
 * Who has a page open: the user joins its editors while it's shown
 * (`document.join`, again every 30 seconds and on reconnecting) and leaves
 * on closing it; the others come from `document.editors` frames, and are
 * read again now and then.
 */
export function useDocumentEditors(documentId: string): string[] {
    const { documents: api } = useAPI();
    const { workspace } = useWorkspace();
    const { getLogger } = useLogger();
    const { onConnected, send, subscribe } = useRealtime();
    const [editors, setEditors] = useState<string[]>([]);
    const workspaceId = workspace?.id ?? '';
    // This tab, as its editor joins: the server tells clients apart by it.
    const clientId = documentClientId(documentId);

    useEffect(() => {
        if (!workspaceId || !documentId) return;
        let cancelled = false;
        const frame = { client_id: clientId, document: documentId };
        const read = () => {
            api.documentsDocumentIdEditorsGet(workspaceId, documentId)
                .then((res) => {
                    if (!cancelled) setEditors(res.data.editors);
                })
                .catch((err: unknown) => {
                    getLogger(
                        '@busypeople/app/pages/workspace/docs/use-editors',
                    ).debug('editors not read', describeError(err));
                });
        };
        const join = () => send('document.join', frame);
        join();
        read();
        const timer = window.setInterval(() => {
            join();
            read();
        }, KEEP_MS);
        const stopConnected = onConnected(() => {
            join();
            read();
        });
        const stopFrames = subscribe((f) => {
            if (f.type !== 'document.editors') return;
            const data = f.data as IEditorsFrame | undefined;
            if (data?.document === documentId && Array.isArray(data.editors)) {
                setEditors(data.editors);
            }
        });
        return () => {
            cancelled = true;
            window.clearInterval(timer);
            stopConnected();
            stopFrames();
            send('document.leave', frame);
            setEditors([]);
        };
    }, [
        api,
        clientId,
        documentId,
        getLogger,
        onConnected,
        send,
        subscribe,
        workspaceId,
    ]);

    return editors;
}
