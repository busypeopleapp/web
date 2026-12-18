import { Link } from 'react-router';

import { documentPath } from '@busypeople/app/pages/workspace/docs/use-docs';
import { ReferenceChip } from '@busypeople/ui/components/reference-chip';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQuery from '@busypeople/ui/hooks/api/use-query';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

import { FileText, ListTodo, Milestone } from 'lucide-react';

/** How many documents linking here are listed. */
const RANGE = 'items=0-49';

/**
 * The documents that link to a page (a mention or a page link in their
 * latest version), those the user can see: pages open, task and milestone
 * descriptions show their project. Read again with the page (on focus).
 */
export function Backlinks({
    documentId,
    round,
}: {
    documentId: string;
    /** Bumped to read them again. */
    round: number;
}) {
    const { __, __n } = useI18N();
    const { documents: api } = useAPI();
    const { workspace } = useWorkspace();
    const workspaceId = workspace?.id ?? '';
    const { data } = useAPIQuery(
        () =>
            api.documentsDocumentIdBacklinksGet(workspaceId, documentId, RANGE),
        [api, documentId, workspaceId, /* effect dep */ round],
        '@busypeople/app/pages/workspace/docs/backlinks',
    );
    const list = data?.list ?? [];
    if (!list.length) return null;

    const row = cn(
        'flex',
        'gap-2',
        'items-center',
        'min-w-0',
        'px-3',
        'py-2',
        'text-sm',
    );
    const icon = cn('shrink-0', 'size-4', 'text-muted-foreground');
    return (
        <section
            aria-label={__('Linked from')}
            className={cn('border-t', 'flex', 'flex-col', 'gap-2', 'pt-4')}
            data-slot="docs-backlinks"
        >
            <h2
                className={cn(
                    'font-medium',
                    'text-muted-foreground',
                    'text-sm',
                )}
            >
                {__n(
                    'Linked from %s document',
                    'Linked from %s documents',
                    list.length,
                    list.length,
                )}
            </h2>
            <ul className={cn('border', 'divide-y', 'rounded-lg')}>
                {list.map((d) =>
                    d.profile === 'page' ? (
                        <li key={d.id}>
                            <Link
                                className={cn(row, 'hover:bg-accent')}
                                to={documentPath(d.id)}
                            >
                                <FileText className={icon} />
                                <span className={cn('truncate')}>
                                    {d.name || __('Untitled')}
                                </span>
                            </Link>
                        </li>
                    ) : (
                        // A description: opened through its task or
                        // milestone; its project said.
                        <li className={row} key={d.id}>
                            {d.profile === 'milestone_description' ? (
                                <Milestone className={icon} />
                            ) : (
                                <ListTodo className={icon} />
                            )}
                            {/* No name of its own: what it is says it. */}
                            {d.name && (
                                <span className={cn('truncate')}>{d.name}</span>
                            )}
                            <span
                                className={cn(
                                    'shrink-0',
                                    'text-muted-foreground',
                                    'text-xs',
                                )}
                            >
                                {d.profile === 'milestone_description'
                                    ? __('Milestone description')
                                    : __('Task description')}
                            </span>
                            {d.project && (
                                <ReferenceChip id={d.project} kind="project" />
                            )}
                        </li>
                    ),
                )}
            </ul>
        </section>
    );
}
