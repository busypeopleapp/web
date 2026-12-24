import { Link } from 'react-router';

import {
    documentPath,
    useDocs,
} from '@busypeople/app/pages/workspace/docs/use-docs';
import { RelativeTime } from '@busypeople/ui/components/relative-time';
import { ViaAppBadges } from '@busypeople/ui/components/via-app-badge';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQuery from '@busypeople/ui/hooks/api/use-query';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

import { FileText } from 'lucide-react';

/** Recent pages shown, at most. */
const SHOWN = 8;

/**
 * The pages the user opened lately (the server keeps 50), newest first,
 * when each was opened; none: nothing shown.
 */
export function RecentPages() {
    const { __ } = useI18N();
    const { documents: api } = useAPI();
    const { workspace } = useWorkspace();
    const { round } = useDocs();
    const workspaceId = workspace?.id ?? '';
    const recent = useAPIQuery(
        () => api.documentsRecentGet(workspaceId),
        [api, round, workspaceId],
        '@busypeople/app/pages/workspace/docs/recent',
    );
    const list = (recent.data?.list ?? []).slice(0, SHOWN);
    if (!list.length) return null;
    return (
        <section
            aria-label={__('Recently opened')}
            className={cn('flex', 'flex-col', 'gap-2')}
            data-slot="docs-recent"
        >
            <h2
                className={cn(
                    'font-medium',
                    'text-muted-foreground',
                    'text-sm',
                )}
            >
                {__('Recently opened')}
            </h2>
            <ul
                className={cn(
                    'gap-2',
                    'grid',
                    'grid-cols-[repeat(auto-fill,minmax(12rem,1fr))]',
                )}
            >
                {list.map((d) => (
                    <li key={d.id}>
                        <Link
                            className={cn(
                                'border',
                                'flex',
                                'flex-col',
                                'gap-1',
                                'hover:bg-accent',
                                'px-3',
                                'py-2',
                                'rounded-lg',
                            )}
                            to={documentPath(d.id)}
                        >
                            <span
                                className={cn(
                                    'flex',
                                    'font-medium',
                                    'gap-1.5',
                                    'items-center',
                                    'min-w-0',
                                    'text-sm',
                                )}
                            >
                                <FileText
                                    aria-hidden
                                    className={cn(
                                        'shrink-0',
                                        'size-4',
                                        'text-muted-foreground',
                                    )}
                                />
                                <span className={cn('truncate')}>
                                    {d.name || __('Untitled')}
                                </span>
                                <ViaAppBadges
                                    created={d.created_via_app}
                                    focusable={false}
                                    updated={d.updated_via_app}
                                />
                            </span>
                            <span
                                className={cn(
                                    'text-muted-foreground',
                                    'text-xs',
                                )}
                            >
                                <RelativeTime
                                    at={d.opened_at}
                                    focusable={false}
                                    sentence={(ago) => __('Opened %s', ago)}
                                />
                            </span>
                        </Link>
                    </li>
                ))}
            </ul>
        </section>
    );
}
