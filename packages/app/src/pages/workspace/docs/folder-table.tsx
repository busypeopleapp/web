import { useMemo } from 'react';
import { Link } from 'react-router';

import { DocsItemMenu } from '@busypeople/app/pages/workspace/docs/item-menu';
import {
    documentItem,
    folderItem,
} from '@busypeople/app/pages/workspace/docs/items';
import {
    STATUS_TONES,
    useStatusLabel,
} from '@busypeople/app/pages/workspace/docs/properties/labels';
import type { useDocumentFilters } from '@busypeople/app/pages/workspace/docs/properties/use-filters';
import {
    documentPath,
    folderPath,
    useFolderName,
} from '@busypeople/app/pages/workspace/docs/use-docs';
import type { AccessLevel } from '@busypeople/lib/documents/access';
import {
    isDocumentStatus,
    reviewState,
    todayUTC,
} from '@busypeople/lib/documents/properties';
import {
    type LabelFilter,
    matchLabelFilter,
    parseLabelFilter,
} from '@busypeople/lib/labels/filter';
import type { DocumentsPropertiesOutput } from '@busypeople/server/client/api';
import { LabelChips } from '@busypeople/ui/components/label-chip';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import { User, UserAvatar } from '@busypeople/ui/components/user';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQuery from '@busypeople/ui/hooks/api/use-query';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useRelativeTime from '@busypeople/ui/hooks/i18n/use-relative-time';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

import { FileText, Folder, FolderKanban, Link2, Lock } from 'lucide-react';
import { DateTime } from 'luxon';

/** A page listed. */
export interface ITablePage {
    access: AccessLevel;
    /** Who made it, when known. */
    created_by?: null | string;
    folder: null | string;
    id: string;
    /** Linked into the folder from its home elsewhere. */
    is_link?: boolean;
    name: string;
    restricted: boolean;
    trashed_at?: null | string;
    updated_at: string;
}

/** A folder listed. */
export interface ITableFolder {
    access: AccessLevel;
    id: string;
    name: string;
    parent: null | string;
    read_only: boolean;
    restricted: boolean;
    system?: string;
    trashed_at?: null | string;
    updated_at: string;
}

type Filters = ReturnType<typeof useDocumentFilters>['filters'];

/** The most pages whose properties are read for a table. */
const MAX_PROPERTIES = 100;

/** The label filter of the filters, read; null: none or unreadable. */
function labelFilterOf(filters: Filters): LabelFilter | null {
    try {
        return parseLabelFilter(filters.labels ?? '');
    } catch {
        return null;
    }
}

/** Whether a page's properties match the filters. */
function matches(
    properties: DocumentsPropertiesOutput | null | undefined,
    filters: Filters,
): boolean {
    if (!properties) return false;
    if (filters.status && properties.status !== filters.status) return false;
    if (!matchLabelFilter(labelFilterOf(filters), properties.labels ?? [])) {
        return false;
    }
    if (filters.reviewer && !properties.reviewers.includes(filters.reviewer)) {
        return false;
    }
    return true;
}

/**
 * A folder's content as a table: its folders, then its pages with their
 * status, labels, review date, reviewers, creator and last change, each
 * with its actions (left out with `actions={false}`, outside Documents). Filtered here (`localFilters`), only the matching pages show;
 * pages already filtered by the server show as given.
 */
export function FolderTable({
    actions = true,
    filters,
    folders,
    localFilters,
    pages,
    version,
}: {
    /** Each row's menu: only within Documents, which runs them. */
    actions?: boolean;
    filters: Filters;
    folders: ITableFolder[];
    /** Filters to apply here (a folder's); else the pages are the result. */
    localFilters: boolean;
    pages: ITablePage[];
    /** Bumped on changes: the properties are read again. */
    version: number;
}) {
    const { __, __n, __p, locale } = useI18N();
    const { documents: api, workspaces: workspacesApi } = useAPI();
    const { workspace } = useWorkspace();
    const statusLabel = useStatusLabel();
    const folderName = useFolderName();
    const workspaceId = workspace?.id ?? '';
    const ids = pages
        .slice(0, MAX_PROPERTIES)
        .map((p) => p.id)
        .join(',');

    // Each page's properties (the list doesn't hold them).
    const properties = useAPIQuery(
        async () => {
            const entries = await Promise.all(
                (ids ? ids.split(',') : []).map((id) =>
                    api
                        .documentsDocumentIdPropertiesGet(workspaceId, id)
                        .then((r) => [id, r.data] as const)
                        .catch(() => [id, null] as const),
                ),
            );
            return { data: new Map(entries) };
        },
        [api, ids, workspaceId, /* effect dep */ version],
        '@busypeople/app/pages/workspace/docs/folder-table:properties',
    );
    const props = properties.data;

    const active = !!(filters.reviewer || filters.status || filters.labels);
    const shownPages = useMemo(
        () =>
            localFilters && active
                ? pages.filter((p) => matches(props?.get(p.id), filters))
                : pages,
        [active, filters, localFilters, pages, props],
    );
    const shownFolders = active ? [] : folders;
    const today = todayUTC();
    const luxon = locale?.luxonCode ?? 'en-US';
    const when = useRelativeTime();

    if (localFilters && active && !props) {
        return <Skeleton className={cn('h-24', 'w-full')} />;
    }
    if (!shownFolders.length && !shownPages.length) {
        return (
            <p className={cn('py-6', 'text-muted-foreground', 'text-sm')}>
                {active
                    ? __('No page matches these filters.')
                    : __('This folder is empty.')}
            </p>
        );
    }

    const th = cn(
        'border-b',
        'font-medium',
        'px-3',
        'py-2',
        'text-left',
        'text-muted-foreground',
        'text-xs',
        'whitespace-nowrap',
    );
    const td = cn('border-b', 'px-3', 'py-2', 'whitespace-nowrap');
    const muted = cn('text-muted-foreground');
    const nameLink = cn(
        'flex',
        'font-medium',
        'gap-2',
        'hover:underline',
        'items-center',
        'min-w-0',
        'underline-offset-4',
    );
    const icon = cn('shrink-0', 'size-4', 'text-muted-foreground');
    const rowMenu = cn(
        'data-[state=open]:opacity-100',
        'focus-visible:opacity-100',
        'group-hover/row:opacity-100',
        'md:opacity-0',
    );

    return (
        <div className={cn('border', 'overflow-x-auto', 'rounded-lg')}>
            <table
                className={cn('border-collapse', 'text-sm', 'w-full')}
                data-slot="docs-table"
            >
                <thead>
                    <tr>
                        <th className={th}>{__p('docs-column', 'Name')}</th>
                        <th className={th}>
                            {__p('document-property', 'Status')}
                        </th>
                        <th className={th}>{__p('labels', 'Labels')}</th>
                        <th className={th}>
                            {__p('document-property', 'Review')}
                        </th>
                        <th className={th}>
                            {__p('document-property', 'Reviewers')}
                        </th>
                        <th className={th}>
                            {__p('docs-column', 'Created by')}
                        </th>
                        <th className={th}>{__p('docs-column', 'Edited')}</th>
                        {actions && (
                            <th className={th}>
                                <span className={cn('sr-only')}>
                                    {__p('docs-column', 'Actions')}
                                </span>
                            </th>
                        )}
                    </tr>
                </thead>
                <tbody className={cn('[&_tr:last-child_td]:border-b-0')}>
                    {shownFolders.map((folder) => {
                        const name = folderName(folder);
                        const Icon = folder.system ? FolderKanban : Folder;
                        return (
                            <tr
                                className={cn('group/row', 'hover:bg-muted/40')}
                                key={folder.id}
                            >
                                <td className={td}>
                                    <Link
                                        className={nameLink}
                                        to={folderPath(folder.id)}
                                    >
                                        <Icon className={icon} />
                                        <span className={cn('truncate')}>
                                            {name}
                                        </span>
                                        {folder.restricted && (
                                            <Lock
                                                aria-label={__('Restricted')}
                                                className={cn(
                                                    'shrink-0',
                                                    'size-3',
                                                    'text-muted-foreground',
                                                )}
                                            />
                                        )}
                                    </Link>
                                </td>
                                <td className={cn(td, muted)} colSpan={5}>
                                    {__p('docs-kind', 'Folder')}
                                </td>
                                <td className={cn(td, muted)}>
                                    {when(folder.updated_at)}
                                </td>
                                {actions && (
                                    <td
                                        className={cn(td, 'text-right', 'w-10')}
                                    >
                                        <DocsItemMenu
                                            align="end"
                                            className={rowMenu}
                                            item={folderItem(folder, name)}
                                        />
                                    </td>
                                )}
                            </tr>
                        );
                    })}
                    {shownPages.map((page) => {
                        const p = props?.get(page.id);
                        const name = page.name || __('Untitled');
                        const status = isDocumentStatus(p?.status)
                            ? p.status
                            : null;
                        const review = reviewState(p?.review_date, today);
                        const reviewDay = p?.review_date
                            ? DateTime.fromISO(p.review_date)
                                  .setLocale(luxon)
                                  .toLocaleString(DateTime.DATE_MED)
                            : '';
                        return (
                            <tr
                                className={cn('group/row', 'hover:bg-muted/40')}
                                key={`${page.id}:${page.folder ?? ''}`}
                            >
                                <td className={cn(td, 'max-w-96')}>
                                    <Link
                                        className={nameLink}
                                        to={documentPath(page.id)}
                                    >
                                        <FileText className={icon} />
                                        <span className={cn('truncate')}>
                                            {name}
                                        </span>
                                        {page.is_link && (
                                            <Link2
                                                aria-label={__('Linked here')}
                                                className={cn(
                                                    'shrink-0',
                                                    'size-3',
                                                    'text-muted-foreground',
                                                )}
                                            />
                                        )}
                                    </Link>
                                </td>
                                <td className={td}>
                                    {status ? (
                                        <span
                                            className={cn(
                                                'font-medium',
                                                'px-2',
                                                'py-0.5',
                                                'rounded-full',
                                                'text-xs',

                                                STATUS_TONES[status],
                                            )}
                                            data-status={status}
                                        >
                                            {statusLabel(status)}
                                        </span>
                                    ) : (
                                        <span className={muted}>—</span>
                                    )}
                                </td>
                                <td className={td}>
                                    {!!p?.labels?.length && (
                                        <LabelChips
                                            compact
                                            labels={p.labels}
                                            max={3}
                                        />
                                    )}
                                </td>
                                <td
                                    className={cn(
                                        td,
                                        review === 'due' && 'font-medium',
                                        review === 'due' && 'text-destructive',
                                        review === 'none' && muted,
                                    )}
                                    data-review={review}
                                >
                                    {review === 'due'
                                        ? __('Due since %s', reviewDay)
                                        : review === 'verified'
                                          ? reviewDay
                                          : '—'}
                                </td>
                                <td className={td}>
                                    {p?.reviewers.length ? (
                                        <span
                                            aria-label={__n(
                                                '%d reviewer',
                                                '%d reviewers',
                                                p.reviewers.length,
                                                p.reviewers.length,
                                            )}
                                            className={cn(
                                                '-space-x-1.5',
                                                'flex',
                                            )}
                                            role="group"
                                        >
                                            {p.reviewers
                                                .slice(0, 3)
                                                .map((id) => (
                                                    <UserAvatar
                                                        api={workspacesApi}
                                                        className={cn(
                                                            'ring-2',
                                                            'ring-background',
                                                        )}
                                                        id={id}
                                                        key={id}
                                                        size="sm"
                                                        workspaceId={
                                                            workspaceId
                                                        }
                                                    />
                                                ))}
                                        </span>
                                    ) : (
                                        <span className={muted}>—</span>
                                    )}
                                </td>
                                <td className={td}>
                                    <User
                                        api={workspacesApi}
                                        id={page.created_by}
                                        workspaceId={workspaceId}
                                    />
                                </td>
                                <td className={cn(td, muted)}>
                                    {when(page.updated_at)}
                                </td>
                                {actions && (
                                    <td
                                        className={cn(td, 'text-right', 'w-10')}
                                    >
                                        <DocsItemMenu
                                            align="end"
                                            className={rowMenu}
                                            item={documentItem(page, name)}
                                        />
                                    </td>
                                )}
                            </tr>
                        );
                    })}
                </tbody>
            </table>
        </div>
    );
}
