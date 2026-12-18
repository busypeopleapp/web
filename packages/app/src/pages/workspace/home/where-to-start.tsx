import { Link } from 'react-router';

import { readOnlyPath } from '@busypeople/app/pages/workspace/docs/use-docs';
import type { DocumentsStartHereFromOutput } from '@busypeople/server/client/api';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@busypeople/ui/components/card';
import { ViaAppBadges } from '@busypeople/ui/components/via-app-badge';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQuery from '@busypeople/ui/hooks/api/use-query';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

import { BookOpen, ChevronRight } from 'lucide-react';

/**
 * The pages a newcomer reads first: the workspace's, then those of their
 * groups and projects, in their order, each opened to read, with where it
 * comes from, all alike in a grid. Nothing when there's none (documents
 * off included).
 */
export function WhereToStartCard() {
    const { __, __p } = useI18N();
    const { home: api } = useAPI();
    const { workspace } = useWorkspace();
    const { data: pages } = useAPIQuery(
        () =>
            workspace
                ? api
                      .homeStartHereGet(workspace.id)
                      .then((r) => ({ data: r.data.list }))
                : Promise.resolve({ data: null }),
        [api, workspace],
        '@busypeople/app/pages/workspace/home:where-to-start',
    );
    if (!pages?.length) return null;
    const source = (from: DocumentsStartHereFromOutput) =>
        from.kind === 'group'
            ? __p('start-here-from', '%s group', from.name ?? '')
            : from.kind === 'project'
              ? __p('start-here-from', '%s project', from.name ?? '')
              : __p('start-here-from', 'Workspace');
    // All alike: columns that fill evenly (two by two for 2 and 4).
    const columns =
        pages.length === 1
            ? []
            : pages.length === 2 || pages.length === 4
              ? ['sm:grid-cols-2']
              : ['lg:grid-cols-3', 'sm:grid-cols-2'];

    return (
        <Card className={cn('border-primary/40', 'gap-3')}>
            <CardHeader>
                <CardTitle className={cn('text-base')}>
                    {__('Where to start')}
                </CardTitle>
                <CardDescription>
                    {__(
                        'Your team picked these pages for newcomers: the workspace’s, then those of your groups and projects. Read them first.',
                    )}
                </CardDescription>
            </CardHeader>
            <CardContent>
                <ol className={cn('gap-2', 'grid', columns)}>
                    {pages.map((page) => (
                        <li className={cn('min-w-0')} key={page.id}>
                            <Link
                                className={cn(
                                    'border',
                                    'flex',
                                    'gap-3',
                                    'h-full',
                                    'hover:bg-accent',
                                    'items-center',
                                    'px-3',
                                    'py-2.5',
                                    'rounded-md',
                                    'text-sm',
                                )}
                                to={readOnlyPath(page.id)}
                            >
                                <BookOpen
                                    aria-hidden
                                    className={cn(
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
                                        'min-w-0',
                                    )}
                                >
                                    <span
                                        className={cn(
                                            'flex',
                                            'gap-1.5',
                                            'items-center',
                                            'min-w-0',
                                        )}
                                    >
                                        <span className={cn('truncate')}>
                                            {page.name || __('Untitled')}
                                        </span>
                                        <ViaAppBadges
                                            created={page.created_via_app}
                                            focusable={false}
                                            updated={page.updated_via_app}
                                        />
                                    </span>
                                    {page.from.length > 0 && (
                                        <span
                                            className={cn(
                                                'font-normal',
                                                'text-muted-foreground',
                                                'text-xs',
                                                'truncate',
                                            )}
                                        >
                                            {page.from.map(source).join(' · ')}
                                        </span>
                                    )}
                                </span>
                                <ChevronRight
                                    aria-hidden
                                    className={cn(
                                        'shrink-0',
                                        'size-4',
                                        'text-muted-foreground',
                                    )}
                                />
                            </Link>
                        </li>
                    ))}
                </ol>
            </CardContent>
        </Card>
    );
}
