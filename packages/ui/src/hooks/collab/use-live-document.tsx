import { useCallback, useEffect, useRef, useState } from 'react';

import { collectReferences } from '@busypeople/lib/documents/references';
import { describeError } from '@busypeople/lib/error/describe';
import useAPI from '@busypeople/ui/hooks/api/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useRealtime from '@busypeople/ui/hooks/realtime/use';
import useBurst from '@busypeople/ui/hooks/realtime/use-burst';
import useMissedChanges from '@busypeople/ui/hooks/realtime/use-missed-changes';
import { useReferences } from '@busypeople/ui/hooks/references/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import {
    keepingScroll,
    replaceInPlace,
} from '@busypeople/ui/lib/rich-text-live';

import type { Editor, JSONContent } from '@tiptap/core';

/** Without realtime, the text is read this often. */
const POLL_MS = 5_000;

/**
 * A page an integration writes live, to read: its latest text, updated in
 * place at each of its saves (the same version, its content replaced), so
 * the reader keeps their place and their selection.
 */
export default function useLiveDocument(
    documentId: string,
    { onSaved }: { onSaved?: () => void } = {},
) {
    const { documents: api } = useAPI();
    const { workspace } = useWorkspace();
    const { status: socket, subscribe } = useRealtime();
    const { request } = useReferences();
    const { getLogger } = useLogger();
    const workspaceId = workspace?.id;
    // What the editor starts from; then it's changed in place.
    const [start, setStart] = useState<null | { content: JSONContent }>(null);
    const [error, setError] = useState(false);
    const editorRef = useRef<Editor | null>(null);
    // The last text read, for an editor made meanwhile.
    const latest = useRef<JSONContent | null>(null);
    const round = useRef(0);
    const savedRef = useRef(onSaved);
    useEffect(() => {
        savedRef.current = onSaved;
    });

    const show = useCallback(() => {
        const editor = editorRef.current;
        const content = latest.current;
        if (!editor || editor.isDestroyed || !content) return;
        try {
            const next = editor.schema.nodeFromJSON(content);
            const tr = replaceInPlace(editor.state.tr, next);
            if (!tr.docChanged) return;
            keepingScroll(editor.view.dom, () =>
                editor.view.dispatch(tr.setMeta('addToHistory', false)),
            );
        } catch {
            // Something this version can't place: the whole text again.
            editor.commands.setContent(content, { emitUpdate: false });
        }
    }, []);

    const read = useCallback(async () => {
        if (!workspaceId) return;
        const mine = ++round.current;
        try {
            const head = (
                await api.documentsDocumentIdVersionsGet(
                    workspaceId,
                    documentId,
                    'items=0-0',
                )
            ).data.list[0];
            const content = head
                ? ((
                      await api.documentsDocumentIdVersionsVersionIdGet(
                          workspaceId,
                          documentId,
                          head.id,
                      )
                  ).data.content as JSONContent)
                : { content: [], type: 'doc' };
            // The last read wins, not the last answer.
            if (mine !== round.current) return;
            latest.current = content;
            request(collectReferences(content));
            setError(false);
            setStart((was) => was ?? { content });
            show();
        } catch (err) {
            if (mine !== round.current) return;
            getLogger('@busypeople/ui/hooks/collab:live-document').debug(
                'could not read a page written live',
                { documentId, error: describeError(err) },
            );
            // What shows stays; the next save reads again.
            setError(true);
        }
    }, [api, documentId, getLogger, request, show, workspaceId]);

    useEffect(() => {
        const rounds = round;
        void read();
        return () => {
            rounds.current++;
        };
    }, [read]);

    const saved = useBurst(() => void read());
    useMissedChanges(saved);
    useEffect(
        () =>
            subscribe((frame) => {
                const event = frame.data as
                    undefined | { data?: { document?: string }; type?: string };
                if (
                    frame.type !== 'document.event' ||
                    event?.data?.document !== documentId ||
                    (event.type !== 'live.saved' &&
                        event.type !== 'version.created')
                ) {
                    return;
                }
                savedRef.current?.();
                saved();
            }),
        [documentId, saved, subscribe],
    );
    useEffect(() => {
        if (socket !== 'unavailable') return;
        const timer = setInterval(() => void read(), POLL_MS);
        return () => clearInterval(timer);
    }, [read, socket]);

    const onEditor = useCallback(
        (editor: Editor | null) => {
            editorRef.current = editor;
            show();
        },
        [show],
    );

    return { error: error && !start, onEditor, start };
}
