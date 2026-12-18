import { useEffect, useState } from 'react';

import { describeError } from '@busypeople/lib/error/describe';
import { isNotFoundError } from '@busypeople/lib/error/service.error';
import { diffWords } from '@busypeople/lib/strings/diff';
import type { DocumentsBlockRevisionOutput } from '@busypeople/server/client/api';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '@busypeople/ui/components/dialog';
import { EmojiText } from '@busypeople/ui/components/emoji';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import { User, UserAvatar } from '@busypeople/ui/components/user';
import { ViaAppBadge } from '@busypeople/ui/components/via-app-badge';
import useAPI from '@busypeople/ui/hooks/api/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useRelativeTime from '@busypeople/ui/hooks/i18n/use-relative-time';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

type BlockState = DocumentsBlockRevisionOutput;

/** A block whose edits are shown: its id in the editor, and its place. */
export interface IBlockRef {
    id: string;
    index: number;
    /** Its node type, to find it in the latest version. */
    type: string;
}

/** A top-level node of a version's content. */
interface INode {
    attrs?: Record<string, unknown>;
    type?: string;
}

/**
 * The block's id in the latest version: the server gives an edited block a
 * new id, which the editor may not have yet. The same id when it's there,
 * else the block at the same place, when it's of the same kind.
 */
function currentId(content: unknown, block: IBlockRef): string {
    const nodes = ((content as { content?: INode[] } | null)?.content ??
        []) as INode[];
    const id = (n: INode | undefined) =>
        (n?.attrs?.['busypeople.id'] as string | undefined) ?? null;
    if (nodes.some((n) => id(n) === block.id)) return block.id;
    const there = nodes[block.index];
    return (there && there.type === block.type && id(there)) || block.id;
}

/** One state of the block: who, when, and what changed from the one before. */
function StateItem({
    previous,
    state,
}: {
    previous: BlockState | undefined;
    state: BlockState;
}) {
    const { __ } = useI18N();
    const { workspaces: api } = useAPI();
    const { workspace } = useWorkspace();
    const ago = useRelativeTime();
    const now = state.markdown ?? '';
    const parts = previous
        ? diffWords(previous.markdown ?? '', now)
        : [{ kind: 'same' as const, text: now }];
    return (
        <li
            className={cn('border-b', 'flex', 'flex-col', 'gap-2', 'pb-3')}
            data-slot="block-history-state"
        >
            <div className={cn('flex', 'gap-2', 'items-center', 'text-xs')}>
                <UserAvatar
                    api={api}
                    id={state.created_by}
                    size="sm"
                    workspaceId={workspace?.id ?? ''}
                />
                <span className={cn('font-medium', 'text-sm')}>
                    <User
                        api={api}
                        id={state.created_by}
                        workspaceId={workspace?.id ?? ''}
                    />
                    <ViaAppBadge
                        className={cn('ml-1.5')}
                        kind="with"
                        named
                        via={state.via_app}
                    />
                </span>
                <span className={cn('text-muted-foreground')}>
                    {ago(state.created_at)}
                    {!previous ? ` · ${__('first version')}` : ''}
                </span>
            </div>
            <p
                className={cn(
                    'font-mono',
                    'text-xs',
                    'whitespace-pre-wrap',
                    'wrap-break-word',
                )}
            >
                {parts.length === 0 ||
                (parts.length === 1 && !parts[0].text) ? (
                    <span className={cn('italic', 'text-muted-foreground')}>
                        {__('(empty)')}
                    </span>
                ) : (
                    parts.map((part, index) =>
                        part.kind === 'added' ? (
                            <ins
                                className={cn(
                                    'bg-green-500/20',
                                    'no-underline',
                                    'rounded-sm',
                                )}
                                key={index}
                            >
                                <EmojiText customOnly text={part.text} />
                            </ins>
                        ) : part.kind === 'removed' ? (
                            <del
                                className={cn(
                                    'bg-red-500/15',
                                    'rounded-sm',
                                    'text-muted-foreground',
                                )}
                                key={index}
                            >
                                <EmojiText customOnly text={part.text} />
                            </del>
                        ) : (
                            <span key={index}>
                                <EmojiText customOnly text={part.text} />
                            </span>
                        ),
                    )
                )}
            </p>
        </li>
    );
}

/**
 * The edits of a block: each of its states, newest first, who wrote it and
 * when, and the words added and removed from the state before.
 */
export function BlockHistoryDialog({
    block,
    documentId,
    onOpenChange,
}: {
    block: IBlockRef;
    documentId: string;
    onOpenChange: (open: boolean) => void;
}) {
    const { __ } = useI18N();
    const { documents: api } = useAPI();
    const { workspace } = useWorkspace();
    const { getLogger } = useLogger();
    const workspaceId = workspace?.id ?? '';
    const [states, setStates] = useState<BlockState[] | null>(null);
    const [error, setError] = useState<null | 'gone' | 'failed'>(null);

    useEffect(() => {
        let cancelled = false;
        void (async () => {
            try {
                // Its id as the latest version has it.
                const head = (
                    await api.documentsDocumentIdVersionsGet(
                        workspaceId,
                        documentId,
                        'items=0-0',
                    )
                ).data.list[0];
                const content = head
                    ? (
                          await api.documentsDocumentIdVersionsVersionIdGet(
                              workspaceId,
                              documentId,
                              head.id,
                          )
                      ).data.content
                    : null;
                const res =
                    await api.documentsDocumentIdBlocksBlockIdHistoryGet(
                        workspaceId,
                        documentId,
                        currentId(content, block),
                    );
                if (!cancelled) setStates(res.data.list);
            } catch (err) {
                if (cancelled) return;
                getLogger(
                    '@busypeople/app/pages/workspace/docs/block-history',
                ).debug('failed to read a block history', describeError(err));
                setError(isNotFoundError(err) ? 'gone' : 'failed');
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [api, block, documentId, getLogger, workspaceId]);

    return (
        <Dialog open onOpenChange={onOpenChange}>
            <DialogContent
                className={cn(
                    'max-h-[85vh]',
                    'overflow-y-auto',
                    'sm:max-w-2xl',
                )}
            >
                <DialogHeader>
                    <DialogTitle>{__('Edits of this block')}</DialogTitle>
                    <DialogDescription>
                        {__(
                            'Newest first, with the words added and removed each time.',
                        )}
                    </DialogDescription>
                </DialogHeader>
                {error ? (
                    <p className={cn('text-muted-foreground', 'text-sm')}>
                        {error === 'gone'
                            ? __(
                                  'No edits yet: this block appears in the history once the page is saved.',
                              )
                            : __('The edits could not be loaded.')}
                    </p>
                ) : !states ? (
                    <Skeleton className={cn('h-32', 'w-full')} />
                ) : (
                    <ol className={cn('flex', 'flex-col', 'gap-3')}>
                        {states.map((state, index) => (
                            <StateItem
                                key={state.id}
                                previous={states[index + 1]}
                                state={state}
                            />
                        ))}
                    </ol>
                )}
            </DialogContent>
        </Dialog>
    );
}
