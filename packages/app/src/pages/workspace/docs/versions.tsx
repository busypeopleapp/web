import { useState } from 'react';

import { describeError } from '@busypeople/lib/error/describe';
import { Button } from '@busypeople/ui/components/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '@busypeople/ui/components/dialog';
import {
    RichTextEditor,
    type RichTextEditorValue,
} from '@busypeople/ui/components/rich-text-editor';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import { ViaAppBadge } from '@busypeople/ui/components/via-app-badge';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQuery from '@busypeople/ui/hooks/api/use-query';
import useAPIQueryPaginated from '@busypeople/ui/hooks/api/use-query-paginated';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useRelativeTime from '@busypeople/ui/hooks/i18n/use-relative-time';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

import { RotateCcw } from 'lucide-react';
import { DateTime } from 'luxon';
import { toast } from 'sonner';

/** Versions read at once. */
const PAGE_SIZE = 30;

/** Nothing to do on a change of a version shown. */
const ignore = () => undefined;

/**
 * A page's versions, newest first: one shown as it was, and restored (as
 * a new version, the current one kept in the history) by an editor.
 */
export function VersionsDialog({
    canEdit,
    documentId,
    onOpenChange,
}: {
    canEdit: boolean;
    documentId: string;
    onOpenChange: (open: boolean) => void;
}) {
    const { __, __n, locale } = useI18N();
    const { documents: api } = useAPI();
    const { workspace } = useWorkspace();
    const { getLogger } = useLogger();
    const ago = useRelativeTime();
    const workspaceId = workspace?.id ?? '';
    const [picked, setPicked] = useState<null | string>(null);
    const [restoring, setRestoring] = useState(false);

    const list = useAPIQueryPaginated(
        (range) =>
            api.documentsDocumentIdVersionsGet(workspaceId, documentId, range),
        PAGE_SIZE,
        [api, documentId, workspaceId],
        '@busypeople/app/pages/workspace/docs/versions:list',
    );
    const latest = list.items[0];
    const shown = list.items.find((v) => v.id === picked) ?? latest;
    const content = useAPIQuery(
        () =>
            shown
                ? api.documentsDocumentIdVersionsVersionIdGet(
                      workspaceId,
                      documentId,
                      shown.id,
                  )
                : Promise.resolve({ data: null }),
        [api, documentId, shown?.id, workspaceId],
        '@busypeople/app/pages/workspace/docs/versions:content',
    );

    const restore = async () => {
        if (!shown) return;
        setRestoring(true);
        try {
            await api.documentsDocumentIdVersionsVersionIdRestorePost(
                workspaceId,
                documentId,
                shown.id,
            );
            // The editors reload it (co-editing starts again from it).
            toast.success(__('Version %d restored.', shown.version));
            onOpenChange(false);
        } catch (err) {
            getLogger('@busypeople/app/pages/workspace/docs/versions').debug(
                'failed to restore a version',
                describeError(err),
            );
            toast.error(__('The version could not be restored.'));
        } finally {
            setRestoring(false);
        }
    };

    const luxon = locale?.luxonCode ?? 'en-US';
    const full = (iso: string) =>
        DateTime.fromISO(iso)
            .setLocale(luxon)
            .toLocaleString(DateTime.DATETIME_MED_WITH_WEEKDAY);

    return (
        <Dialog open onOpenChange={onOpenChange}>
            <DialogContent
                className={cn('max-h-[90vh]', 'sm:max-w-5xl')}
                data-slot="docs-versions"
            >
                <DialogHeader>
                    <DialogTitle>{__('Version history')}</DialogTitle>
                    <DialogDescription>
                        {__(
                            'Each save of the page, newest first. Restoring one makes it the latest; nothing is lost.',
                        )}
                    </DialogDescription>
                </DialogHeader>
                <div
                    className={cn(
                        'flex',
                        'flex-col',
                        'gap-4',
                        'md:flex-row',
                        'min-h-0',
                    )}
                >
                    <ol
                        aria-label={__('Versions')}
                        className={cn(
                            'flex',
                            'flex-col',
                            'gap-1',
                            'max-h-48',
                            'md:max-h-[65vh]',
                            'md:w-64',
                            'overflow-y-auto',
                            'shrink-0',
                        )}
                        key={list.resetKey}
                    >
                        {list.loading && !list.items.length && (
                            <Skeleton className={cn('h-24', 'w-full')} />
                        )}
                        {list.items.map((v) => {
                            const changed = Object.keys(v.diff ?? {}).length;
                            const active = v.id === shown?.id;
                            return (
                                <li key={v.id}>
                                    <button
                                        aria-current={active || undefined}
                                        className={cn(
                                            'flex',
                                            'flex-col',
                                            'hover:bg-accent',
                                            'px-2',
                                            'py-1.5',
                                            'rounded-md',
                                            'text-left',
                                            'w-full',

                                            active && 'bg-accent',
                                        )}
                                        title={full(v.created_at)}
                                        type="button"
                                        onClick={() => setPicked(v.id)}
                                    >
                                        <span
                                            className={cn(
                                                'font-medium',
                                                'text-sm',
                                            )}
                                        >
                                            {v.id === latest?.id
                                                ? __(
                                                      'Version %d (current)',
                                                      v.version,
                                                  )
                                                : __('Version %d', v.version)}
                                            <ViaAppBadge
                                                className={cn('ml-1.5')}
                                                focusable={false}
                                                named
                                                via={v.via_app}
                                            />
                                        </span>
                                        <span
                                            className={cn(
                                                'text-muted-foreground',
                                                'text-xs',
                                            )}
                                        >
                                            {ago(v.created_at)}
                                            {changed > 0 &&
                                                ` · ${__n(
                                                    '%d block changed',
                                                    '%d blocks changed',
                                                    changed,
                                                    changed,
                                                )}`}
                                        </span>
                                    </button>
                                </li>
                            );
                        })}
                        <li aria-hidden ref={list.sentinelRef} />
                    </ol>
                    <section
                        aria-label={
                            shown ? __('Version %d', shown.version) : undefined
                        }
                        className={cn(
                            'border',
                            'flex',
                            'flex-1',
                            'flex-col',
                            'gap-3',
                            'md:max-h-[65vh]',
                            'min-w-0',
                            'overflow-y-auto',
                            'p-3',
                            'rounded-md',
                        )}
                    >
                        {shown && canEdit && shown.id !== latest?.id && (
                            <Button
                                className={cn('self-end')}
                                confirmOnClick={{
                                    message: __(
                                        'It becomes the latest version; the current one stays in the history.',
                                    ),
                                    title: __(
                                        'Restore version %d?',
                                        shown.version,
                                    ),
                                }}
                                disabled={restoring}
                                size="sm"
                                onClick={() => void restore()}
                            >
                                <RotateCcw />
                                {__('Restore this version')}
                            </Button>
                        )}
                        {content.loading && !content.data ? (
                            <Skeleton className={cn('h-48', 'w-full')} />
                        ) : content.error ? (
                            <p className={cn('text-destructive', 'text-sm')}>
                                {__('This version could not be loaded.')}
                            </p>
                        ) : (
                            <RichTextEditor
                                className={cn(
                                    'border-0',
                                    'dark:bg-transparent',
                                    'shadow-none',
                                )}
                                // A new editor for each version shown.
                                key={shown?.id}
                                profile="page"
                                readOnly
                                value={
                                    (content.data?.content ??
                                        null) as RichTextEditorValue
                                }
                                onChange={ignore}
                            />
                        )}
                    </section>
                </div>
            </DialogContent>
        </Dialog>
    );
}
