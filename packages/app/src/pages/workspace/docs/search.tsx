import { Link, useSearchParams } from 'react-router';

import { DocsHeader } from '@busypeople/app/pages/workspace/docs/header';
import { Marked } from '@busypeople/app/pages/workspace/docs/marked';
import { documentPath } from '@busypeople/app/pages/workspace/docs/use-docs';
import {
    excerptParts,
    highlightWords,
    searchable,
} from '@busypeople/lib/documents/search';
import { RelativeTime } from '@busypeople/ui/components/relative-time';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQueryPaginated from '@busypeople/ui/hooks/api/use-query-paginated';
import useDashboardPage from '@busypeople/ui/hooks/dashboard/use-page';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

import { FileText } from 'lucide-react';

/** Results read at once. */
const PAGE_SIZE = 20;

/**
 * A search excerpt: its text, the matches marked. Built from text nodes,
 * never HTML (the server marks matches with control characters).
 */
function Excerpt({ excerpt }: { excerpt: string }) {
    const parts = excerptParts(excerpt);
    if (!parts.length) return null;
    return (
        <p
            className={cn('line-clamp-2', 'text-muted-foreground', 'text-sm')}
            data-slot="docs-search-excerpt"
        >
            <Marked parts={parts} />
        </p>
    );
}

/** The results of a search that can be run, read as the list scrolls. */
function SearchResults({ query }: { query: string }) {
    const { __ } = useI18N();
    const { documents: api } = useAPI();
    const { workspace } = useWorkspace();
    const workspaceId = workspace?.id ?? '';
    const results = useAPIQueryPaginated(
        (range) => api.documentsSearchGet(workspaceId, query, range),
        PAGE_SIZE,
        [api, query, workspaceId],
        '@busypeople/app/pages/workspace/docs/search',
    );

    if (results.loading && !results.items.length) {
        return <Skeleton className={cn('h-24', 'w-full')} />;
    }
    if (results.error && !results.items.length) {
        return (
            <p className={cn('text-destructive', 'text-sm')}>
                {__('The search failed.')}
            </p>
        );
    }
    if (!results.items.length) {
        return (
            <p className={cn('py-6', 'text-muted-foreground', 'text-sm')}>
                {__(
                    'No page holds these words. Accents count: “ete” doesn’t find “été”.',
                )}
            </p>
        );
    }
    return (
        <ul
            className={cn('border', 'divide-y', 'rounded-lg')}
            data-slot="docs-search-results"
            key={results.resetKey}
        >
            {results.items.map((d) => (
                <li key={d.id}>
                    <Link
                        className={cn(
                            'flex',
                            'gap-3',
                            'hover:bg-accent',
                            'items-start',
                            'px-4',
                            'py-3',
                        )}
                        to={documentPath(d.id)}
                    >
                        <FileText
                            aria-hidden
                            className={cn(
                                'mt-0.5',
                                'shrink-0',
                                'size-4',
                                'text-muted-foreground',
                            )}
                        />
                        <span
                            className={cn(
                                'flex',
                                'flex-1',
                                'flex-col',
                                'gap-0.5',
                                'min-w-0',
                            )}
                        >
                            <span
                                className={cn(
                                    'font-medium',
                                    'text-sm',
                                    'truncate',
                                )}
                            >
                                {/* Its words found, marked too. */}
                                <Marked
                                    parts={highlightWords(
                                        d.name || __('Untitled'),
                                        query,
                                    )}
                                />
                            </span>
                            <Excerpt excerpt={d.excerpt} />
                            <span
                                className={cn(
                                    'text-muted-foreground',
                                    'text-xs',
                                )}
                            >
                                <RelativeTime
                                    at={d.updated_at}
                                    focusable={false}
                                    sentence={(ago) => __('Edited %s', ago)}
                                />
                            </span>
                        </span>
                    </Link>
                </li>
            ))}
            <li aria-hidden ref={results.sentinelRef} />
        </ul>
    );
}

/**
 * The pages whose name or text holds the words looked for (`?q=`), best
 * first: each with an excerpt of where they're found.
 */
const DocsSearch = () => {
    const { __ } = useI18N();
    const [params] = useSearchParams();
    const query = (params.get('q') ?? '').trim();

    useDashboardPage({
        bare: true,
        title: query ? __('Search: %s', query) : __('Search'),
    });

    return (
        <div
            className={cn('flex', 'flex-1', 'flex-col')}
            data-slot="docs-search"
        >
            <DocsHeader breadcrumb={[{ label: __('Search') }]} />
            <section
                className={cn(
                    'flex',
                    'flex-col',
                    'gap-4',
                    'md:px-10',
                    'px-4',
                    'py-8',
                )}
            >
                <h1 className={cn('font-bold', 'text-3xl', 'tracking-tight')}>
                    {query ? __('“%s”', query) : __('Search')}
                </h1>
                {searchable(query) ? (
                    <SearchResults key={query} query={query} />
                ) : (
                    <p className={cn('text-muted-foreground', 'text-sm')}>
                        {__(
                            'Type 2 letters or more in the search box, in the sidebar.',
                        )}
                    </p>
                )}
            </section>
        </div>
    );
};

export default DocsSearch;
