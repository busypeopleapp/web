import { useEffect, useMemo, useState } from 'react';
import { useParams, useSearchParams } from 'react-router';

import { useRecordRecent } from '@busypeople/app/layouts/palette/use-recent';
import { ApprovalsSection } from '@busypeople/app/pages/workspace/docs/approvals';
import { Backlinks } from '@busypeople/app/pages/workspace/docs/backlinks';
import {
    BlockHistoryDialog,
    type IBlockRef,
} from '@busypeople/app/pages/workspace/docs/block-history';
import { CommentsPanel } from '@busypeople/app/pages/workspace/docs/comments';
import {
    DocsHeader,
    type IDocsCrumb,
} from '@busypeople/app/pages/workspace/docs/header';
import { DocsItemMenu } from '@busypeople/app/pages/workspace/docs/item-menu';
import {
    documentItem,
    folderIcon,
} from '@busypeople/app/pages/workspace/docs/items';
import { PageLinks } from '@busypeople/app/pages/workspace/docs/page-links';
import { NotFound } from '@busypeople/app/pages/workspace/docs/parts';
import { PagePeople } from '@busypeople/app/pages/workspace/docs/people';
import { PropertiesPanel } from '@busypeople/app/pages/workspace/docs/properties/panel';
import { UnsentDialog } from '@busypeople/app/pages/workspace/docs/unsent-dialog';
import { useBlockFocus } from '@busypeople/app/pages/workspace/docs/use-block-focus';
import {
    changeCount,
    documentPath,
    folderPath,
    itemChange,
    READ_ONLY,
    useDocs,
    useFolderName,
} from '@busypeople/app/pages/workspace/docs/use-docs';
import { useDocumentEditors } from '@busypeople/app/pages/workspace/docs/use-editors';
import { useFavorites } from '@busypeople/app/pages/workspace/docs/use-favorites';
import { useThreads } from '@busypeople/app/pages/workspace/docs/use-threads';
import { VersionsDialog } from '@busypeople/app/pages/workspace/docs/versions';
import debounce from '@busypeople/lib/async/debounce';
import { hasAccess } from '@busypeople/lib/documents/access';
import { isNotFoundError } from '@busypeople/lib/error/service.error';
import { Badge } from '@busypeople/ui/components/badge';
import { Button } from '@busypeople/ui/components/button';
import { Document } from '@busypeople/ui/components/document';
import {
    Sheet,
    SheetContent,
    SheetDescription,
    SheetHeader,
    SheetTitle,
} from '@busypeople/ui/components/sheet';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import {
    Tooltip,
    TooltipContent,
    TooltipTrigger,
} from '@busypeople/ui/components/tooltip';
import { UserAvatar } from '@busypeople/ui/components/user';
import { ViaAppBadges } from '@busypeople/ui/components/via-app-badge';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQuery from '@busypeople/ui/hooks/api/use-query';
import useAuth from '@busypeople/ui/hooks/auth/use';
import useDashboardPage from '@busypeople/ui/hooks/dashboard/use-page';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useRelativeTime from '@busypeople/ui/hooks/i18n/use-relative-time';
import {
    useMemberDisplayName,
    useMembers,
} from '@busypeople/ui/hooks/members/use-member';
import { useIsMobile } from '@busypeople/ui/hooks/use-mobile';
import useWorkspaceSettings from '@busypeople/ui/hooks/workspace-settings/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import useWorkspaceState from '@busypeople/ui/hooks/workspace/use-state';
import type {
    ICommentAnchor,
    ICommentBlock,
    ICommentsView,
    IRichTextComments,
} from '@busypeople/ui/lib/rich-text-comments';
import { cn } from '@busypeople/ui/lib/utils';

import {
    Bell,
    BellRing,
    Eye,
    FileText,
    History,
    LayoutTemplate,
    MessageSquare,
    PanelRight,
    Pencil,
    Star,
} from 'lucide-react';
import { DateTime } from 'luxon';
import { toast } from 'sonner';

/** Shown this long, a page counts as opened (recent pages). */
const OPENED_AFTER_MS = 1_500;

/** Where the details panel's state is kept, in this browser. */
const DETAILS_KEY = 'docs-details-open';

/** Whether the details panel was left open (open by default). */
function readDetailsOpen(): boolean {
    try {
        return window.localStorage.getItem(DETAILS_KEY) !== 'false';
    } catch {
        return true;
    }
}

/** Who else has the page open: their avatars, a few at most. */
function Editors({ documentId }: { documentId: string }) {
    const { __n } = useI18N();
    const { user } = useAuth();
    const { workspaces: workspacesApi } = useAPI();
    const { workspace } = useWorkspace();
    // The user first, then the others who have it open.
    const me = user?.id;
    const others = useDocumentEditors(documentId).filter((id) => id !== me);
    const people = me ? [me, ...others] : others;
    if (!people.length) return null;
    return (
        <span
            aria-label={__n(
                '%d person has this page open',
                '%d people have this page open',
                people.length,
                people.length,
            )}
            className={cn('-space-x-1.5', 'flex', 'mr-1')}
            data-slot="docs-editors"
            role="group"
        >
            {people.slice(0, 5).map((id) => (
                <UserAvatar
                    api={workspacesApi}
                    className={cn('ring-2', 'ring-background')}
                    id={id}
                    key={id}
                    presence
                    size="sm"
                    workspaceId={workspace?.id ?? ''}
                />
            ))}
        </span>
    );
}

/**
 * When the page was last changed, said live ("a few seconds ago", "a
 * minute ago", "2 minutes ago"…); who and the full date on hover.
 */
function LastEdit({ at, by }: { at: string; by: null | string }) {
    const { __, locale } = useI18N();
    const { workspaces: api } = useAPI();
    const { workspace } = useWorkspace();
    const displayName = useMemberDisplayName();
    const members = useMembers(api, workspace?.id, by ? [by] : []);
    const relative = useRelativeTime();
    const when = DateTime.fromISO(at).setLocale(locale?.luxonCode ?? 'en-US');
    if (!when.isValid) return null;
    const ago = relative(when);
    const full = when.toLocaleString(DateTime.DATETIME_MED_WITH_WEEKDAY);
    const member = by ? members[by] : null;
    return (
        <Tooltip>
            <TooltipTrigger asChild>
                <span
                    className={cn(
                        'cursor-default',
                        'hidden',
                        'md:inline',
                        'mr-2',
                        'text-muted-foreground',
                        'text-xs',
                    )}
                    data-slot="docs-last-edit"
                    // Reached by keyboard too, for its tooltip.
                    tabIndex={0}
                >
                    {__('Edited %s', ago)}
                </span>
            </TooltipTrigger>
            <TooltipContent>
                {member
                    ? __('Edited by %s, %s', displayName(member), full)
                    : full}
            </TooltipContent>
        </Tooltip>
    );
}

/**
 * A page, edge to edge: a slim header stuck to the top (its folders, when
 * it was last changed, who else has it open, its access and actions), its
 * content, and a details panel beside it (its properties, links and
 * backlinks), which can be hidden.
 */
const DocsPage = () => {
    const { __, __p } = useI18N();
    const { user } = useAuth();
    // A mention's notification leads to its block.
    useBlockFocus();
    const { documentId = '' } = useParams();
    const { documents: api } = useAPI();
    const { workspace } = useWorkspace();
    const { changes, refresh, reveal, round } = useDocs();
    // Its folders' ids, once read: renamed or moved, the path reads again.
    const [pathIds, setPathIds] = useState<string[]>([]);
    const [detailsOpen, setDetailsOpen] = useState(readDetailsOpen);
    // Small screens: no side panel, its details in a sheet.
    const isMobile = useIsMobile();
    const [detailsSheet, setDetailsSheet] = useState(false);
    // Its versions shown (to restore one), a block's edits shown.
    const [versionsOpen, setVersionsOpen] = useState(false);
    const [blockEdits, setBlockEdits] = useState<IBlockRef | null>(null);
    // Its comment threads: shown beside it, next to its details when they
    // are open too (in a sheet on small screens, one sheet at a time), one
    // of them shown more. Opened by their button, or by a thread clicked,
    // started or linked: the details stay as they are.
    const threads = useThreads(documentId);
    const [commentsOpen, setCommentsOpen] = useState(false);
    const [activeThread, setActiveThread] = useState<null | string>(null);
    // The editor's ways to show threads (scroll to one, what a block is).
    const [commentsView, setCommentsView] = useState<ICommentsView | null>(
        null,
    );
    // Selected text a thread is being opened on.
    const [draft, setDraft] = useState<ICommentAnchor | ICommentBlock | null>(
        null,
    );
    // `?thread=` (a notification): its thread shown, then the URL cleaned.
    const [params, setParams] = useSearchParams();
    const linkedThread = params.get('thread');
    // `?history=1` (an "updated" notification): its versions shown.
    const linkedHistory = params.get('history') === '1';
    useEffect(() => {
        if (!linkedHistory) return;
        setVersionsOpen(true);
        setParams(
            (p) => {
                p.delete('history');
                return p;
            },
            { replace: true },
        );
    }, [linkedHistory, setParams]);
    useEffect(() => {
        if (!linkedThread) return;
        setActiveThread(linkedThread);
        setCommentsOpen(true);
        setParams(
            (p) => {
                p.delete('thread');
                return p;
            },
            { replace: true },
        );
    }, [linkedThread, setParams]);
    // Open threads on whole blocks, by every id their block had: the
    // editor finds its block under any of them.
    const blockThreads = useMemo(() => {
        const map = new Map<string, string[]>();
        for (const t of threads.threads) {
            if (t.anchor !== 'block' || t.resolved_at || t.orphaned) continue;
            for (const id of t.block_ids) {
                map.set(id, [...(map.get(id) ?? []), t.id]);
            }
        }
        return map;
    }, [threads.threads]);
    const openThreads = useMemo(
        () =>
            new Set(
                threads.threads.filter((t) => !t.resolved_at).map((t) => t.id),
            ),
        [threads.threads],
    );
    // Its latest change seen live (the server's date follows its
    // snapshots, up to 30 s later), and who made it.
    const [liveEdit, setLiveEdit] = useState<{
        at: null | string;
        by: null | string;
        document: string;
    } | null>(null);
    // Whether some of the user's changes to it wait to be sent.
    const [unsent, setUnsent] = useState(false);
    // Where the document puts its Edit, Save and Cancel buttons.
    const [controls, setControls] = useState<HTMLElement | null>(null);
    const folderName = useFolderName();
    const workspaceId = workspace?.id ?? '';
    const deps = [
        api,
        documentId,
        workspaceId,
        /* effect dep */ round,
        /* effect dep */ changeCount(changes, [
            itemChange(documentId),
            ...pathIds.map(itemChange),
        ]),
    ];

    const document = useAPIQuery(
        () => api.documentsDocumentIdGet(workspaceId, documentId),
        deps,
        '@busypeople/app/pages/workspace/docs/page:document',
    );
    const path = useAPIQuery(
        () => api.documentsDocumentIdPathGet(workspaceId, documentId),
        deps,
        '@busypeople/app/pages/workspace/docs/page:path',
    );

    const current = document.data;
    const folders = useMemo(() => path.data?.list ?? [], [path.data]);
    useEffect(() => {
        setPathIds(folders.map((f) => f.id));
    }, [folders]);

    // Opened in the tree, down to its folder.
    useEffect(() => {
        if (folders.length) reveal(folders.map((f) => f.id));
    }, [folders, reveal]);

    // Opened: in the user's recent pages, once per opening, once it's
    // been shown a moment (a page just passed through doesn't count).
    const openedId = current && !current.trashed_at ? current.id : null;
    useEffect(() => {
        if (!openedId || !workspaceId) return;
        const stop = new AbortController();
        debounce(
            `docs-opened:${openedId}`,
            () =>
                void api
                    .documentsDocumentIdOpenedPost(workspaceId, openedId)
                    .catch(() => undefined),
            OPENED_AFTER_MS,
            stop.signal,
        );
        return () => stop.abort();
    }, [api, openedId, workspaceId]);
    const favorites = useFavorites();
    // Followed (its updates notified), and whether it's a template.
    const [followRound, setFollowRound] = useState(0);
    const follow = useAPIQuery(
        () => api.documentsDocumentIdFollowGet(workspaceId, documentId),
        [api, documentId, followRound, workspaceId],
        '@busypeople/app/pages/workspace/docs/page:follow',
    );
    const properties = useAPIQuery(
        () => api.documentsDocumentIdPropertiesGet(workspaceId, documentId),
        [
            api,
            documentId,
            workspaceId,
            /* effect dep */ changeCount(changes, [itemChange(documentId)]),
            /* effect dep */ round,
        ],
        '@busypeople/app/pages/workspace/docs/page:template',
    );
    const following = follow.data?.following ?? false;
    const isTemplate = properties.data?.template ?? false;
    const toggleFollow = async () => {
        try {
            if (following) {
                await api.documentsDocumentIdFollowDelete(
                    workspaceId,
                    documentId,
                );
            } else {
                await api.documentsDocumentIdFollowPut(workspaceId, documentId);
            }
            toast.success(
                following
                    ? __('You no longer follow this page.')
                    : __('You follow this page: its updates are notified.'),
            );
            setFollowRound((r) => r + 1);
        } catch {
            toast.error(__('The page could not be followed.'));
        }
    };
    const toggleTemplate = async () => {
        try {
            await api.documentsDocumentIdTemplatePut(workspaceId, documentId, {
                template: !isTemplate,
            });
            toast.success(
                isTemplate
                    ? __('This page is no longer a template.')
                    : __(
                          'This page is a template: new pages can start from it.',
                      ),
            );
            refresh();
        } catch {
            toast.error(__('The page could not be changed.'));
        }
    };

    const name = current?.name || __('Untitled');
    // Offered again by the palette.
    useRecordRecent(
        current
            ? {
                  href: documentPath(current.id),
                  id: current.id,
                  kind: 'document',
                  label: name,
              }
            : null,
    );
    const live = !!current && !current.trashed_at;
    // A read-only workspace: read, never changed (nor commented, followed…).
    const { readOnly } = useWorkspaceState();
    const writable = live && !readOnly;
    // `?readonly` (the pages to read first…): shown to read, even to an editor,
    // who switches to editing from the header.
    const reading = params.has(READ_ONLY);
    const mayEdit = writable && hasAccess(current?.access, 'edit');
    const canEdit = mayEdit && !reading;
    const canManage = writable && hasAccess(current?.access, 'manage');
    const { documents: settings } = useWorkspaceSettings();
    // Comments off in the workspace (its plan): no new threads or
    // replies; those there are still shown, read and resolved.
    const canResolve = writable && hasAccess(current?.access, 'comment');
    const canComment = settings.comments && canResolve;
    const showComments = settings.comments || threads.threads.length > 0;
    // A commenter marks the text they comment (co-editing on: their marks
    // go as steps); without co-editing, they comment on the whole page.
    const commentOnly = !canEdit && canComment && settings.coediting;
    // What the editor does with threads: their text marked, a click shows
    // them, "Comment" on selected text opens one (editors: it marks the
    // text).
    const comments = useMemo<IRichTextComments>(
        () => ({
            active: activeThread,
            bind: setCommentsView,
            blockBadgeLabel: __('Comments on this block'),
            blocks: blockThreads,
            onOpen: (thread) => {
                setActiveThread(thread);
                setCommentsOpen(true);
            },
            onStart:
                canComment && (canEdit || commentOnly)
                    ? (anchor) => {
                          setDraft((was) => {
                              if (was && 'apply' in was) was.cancel();
                              return anchor;
                          });
                          setActiveThread(null);
                          setCommentsOpen(true);
                      }
                    : undefined,
            // A whole block: no steps, so any commenter, co-editing or not.
            onStartBlock: canComment
                ? (block) => {
                      setDraft((was) => {
                          if (was && 'apply' in was) was.cancel();
                          return block;
                      });
                      setActiveThread(null);
                      setCommentsOpen(true);
                  }
                : undefined,
            open: openThreads,
        }),
        [
            __,
            activeThread,
            blockThreads,
            canComment,
            canEdit,
            commentOnly,
            openThreads,
        ],
    );

    // The page draws its own header; the title names the window.
    useDashboardPage({ bare: true, title: name });

    const toggleDetails = () => {
        setDetailsOpen((open) => {
            try {
                window.localStorage.setItem(DETAILS_KEY, String(!open));
            } catch {
                // Not kept: open again next time.
            }
            return !open;
        });
    };

    if (document.error) {
        return (
            <div className={cn('p-4')}>
                {isNotFoundError(document.error) ? (
                    <NotFound kind="document" />
                ) : (
                    <p className={cn('text-destructive', 'text-sm')}>
                        {__('The page could not be loaded.')}
                    </p>
                )}
            </div>
        );
    }
    if (!current) {
        return (
            <div className={cn('p-4')}>
                <Skeleton className={cn('h-48', 'w-full')} />
            </div>
        );
    }

    const item = documentItem(current, name);
    const breadcrumb: IDocsCrumb[] = [
        // Folders the user can't see are left out (its home folder too,
        // maybe): a gap before.
        ...((folders.length ? folders[0].parent : current.folder)
            ? [{ label: '…' }]
            : []),
        ...folders.map((f) => ({
            href: folderPath(f.id),
            icon: folderIcon(f),
            label: folderName(f),
        })),
        { icon: FileText, label: name },
    ];
    const seen = liveEdit?.document === current.id ? liveEdit : null;
    const editedAt =
        // As dates: the server's carries its zone offset, ours is UTC.
        seen?.at && Date.parse(seen.at) > Date.parse(current.updated_at)
            ? seen.at
            : current.updated_at;

    // Its properties, links and backlinks: beside it, or in a sheet on
    // small screens.
    const details = (
        <>
            <PropertiesPanel
                canEdit={canEdit}
                documentId={current.id}
                key={current.id}
                version={changeCount(changes, [itemChange(current.id)])}
            />
            <ApprovalsSection
                documentId={current.id}
                key={`approvals:${current.id}`}
                name={name}
                project={current.projects[0] ?? null}
            />
            <PagePeople
                createdAt={current.created_at}
                createdBy={current.created_by}
                // Only the user's own following is known for now.
                followers={following && user?.id ? [user.id] : []}
                onUnfollow={readOnly ? undefined : () => void toggleFollow()}
            />
            <PageLinks
                canEdit={canEdit}
                canManage={canManage}
                document={current}
                onChanged={refresh}
            />
            <Backlinks documentId={current.id} round={round} />
        </>
    );

    const templateEntries =
        canManage && settings.templates
            ? [
                  {
                      icon: LayoutTemplate,
                      label: isTemplate
                          ? __('Stop using as a template')
                          : __('Use as a template'),
                      onSelect: () => void toggleTemplate(),
                  },
              ]
            : [];
    const versionsEntry = {
        icon: History,
        label: __('Version history'),
        onSelect: () => setVersionsOpen(true),
    };
    const commentsPanel = (
        <CommentsPanel
            active={activeThread}
            canComment={canComment}
            canManage={canManage}
            canResolve={canResolve}
            documentId={current.id}
            draft={draft}
            error={threads.error}
            loading={threads.loading}
            threads={threads.threads}
            view={commentsView}
            onActive={setActiveThread}
            onDraftDone={(thread) => {
                setDraft(null);
                setActiveThread(thread);
                if (thread) threads.reload();
            }}
        />
    );
    const openCount = openThreads.size;
    // Large screens: each panel shown as its own button says, whatever the
    // other one does.
    const showCommentsPanel = !isMobile && commentsOpen && showComments;
    const showDetailsPanel = !isMobile && detailsOpen;

    return (
        <div className={cn('flex', 'flex-1', 'flex-col')} data-slot="docs-page">
            {versionsOpen && (
                <VersionsDialog
                    canEdit={canEdit}
                    documentId={current.id}
                    onOpenChange={setVersionsOpen}
                />
            )}
            {blockEdits && (
                <BlockHistoryDialog
                    block={blockEdits}
                    documentId={current.id}
                    onOpenChange={(open) => !open && setBlockEdits(null)}
                />
            )}
            <Sheet
                open={isMobile && commentsOpen && showComments}
                onOpenChange={setCommentsOpen}
            >
                <SheetContent className={cn('overflow-y-auto')}>
                    <SheetHeader>
                        <SheetTitle>{__('Comments')}</SheetTitle>
                        <SheetDescription className={cn('sr-only')}>
                            {name}
                        </SheetDescription>
                    </SheetHeader>
                    <div className={cn('pb-6', 'px-4')}>{commentsPanel}</div>
                </SheetContent>
            </Sheet>
            <Sheet
                open={isMobile && detailsSheet}
                onOpenChange={setDetailsSheet}
            >
                <SheetContent className={cn('overflow-y-auto')}>
                    <SheetHeader>
                        <SheetTitle>{__('Page details')}</SheetTitle>
                        <SheetDescription className={cn('sr-only')}>
                            {name}
                        </SheetDescription>
                    </SheetHeader>
                    <div
                        className={cn(
                            'flex',
                            'flex-col',
                            'gap-6',
                            'pb-6',
                            'px-4',
                        )}
                    >
                        {details}
                    </div>
                </SheetContent>
            </Sheet>
            <UnsentDialog unsent={unsent} />
            <DocsHeader breadcrumb={breadcrumb}>
                {/* Theirs to read, not to change: said where it stays in sight. */}
                {live && (!mayEdit || reading) && (
                    <Badge
                        className={cn('gap-1', 'shrink-0')}
                        data-slot="docs-read-only"
                        title={
                            mayEdit
                                ? __('Opened to read: “Edit” to change it.')
                                : canComment
                                  ? __(
                                        'You can read and comment on this page, not edit it.',
                                    )
                                  : __('You can read this page, not edit it.')
                        }
                        variant="outline"
                    >
                        <Eye aria-hidden className={cn('size-3')} />
                        {__('Read only')}
                    </Badge>
                )}
                <ViaAppBadges
                    className={cn('mr-2')}
                    created={current.created_via_app}
                    updated={current.updated_via_app}
                />
                <LastEdit at={editedAt} by={seen?.by ?? null} />
                <Editors documentId={current.id} />
                <span
                    className={cn(
                        'empty:hidden',
                        'flex',
                        'gap-1',
                        'items-center',
                    )}
                    data-slot="docs-edit-controls"
                    ref={setControls}
                />
                {reading && mayEdit && (
                    <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                            setParams(
                                (p) => {
                                    p.delete(READ_ONLY);
                                    return p;
                                },
                                { replace: true },
                            )
                        }
                    >
                        <Pencil />
                        {__p('documents-action', 'Edit')}
                    </Button>
                )}
                {!current.trashed_at && !readOnly && follow.data && (
                    <Button
                        aria-label={
                            following
                                ? __('Stop following this page')
                                : __('Follow this page')
                        }
                        aria-pressed={following}
                        size="icon-sm"
                        title={
                            following
                                ? __('Stop following this page')
                                : __('Follow this page')
                        }
                        variant="ghost"
                        onClick={() => void toggleFollow()}
                    >
                        {following ? <BellRing /> : <Bell />}
                    </Button>
                )}
                {!current.trashed_at && !readOnly && (
                    <Button
                        aria-label={
                            favorites.isFavorite(current.id)
                                ? __('Remove from favorites')
                                : __('Add to favorites')
                        }
                        aria-pressed={favorites.isFavorite(current.id)}
                        size="icon-sm"
                        title={
                            favorites.isFavorite(current.id)
                                ? __('Remove from favorites')
                                : __('Add to favorites')
                        }
                        variant="ghost"
                        onClick={() => void favorites.toggle(current.id)}
                    >
                        <Star
                            className={cn(
                                favorites.isFavorite(current.id) &&
                                    'fill-amber-400',
                                favorites.isFavorite(current.id) &&
                                    'text-amber-400',
                            )}
                        />
                    </Button>
                )}
                {!isMobile && showComments && (
                    <Button
                        aria-label={
                            commentsOpen
                                ? __('Hide the comments')
                                : __('Show the comments (%d open)', openCount)
                        }
                        aria-pressed={commentsOpen}
                        className={cn(
                            'gap-1',
                            'px-2',

                            commentsOpen && 'bg-accent',
                        )}
                        size="sm"
                        title={
                            commentsOpen
                                ? __('Hide the comments')
                                : __('Show the comments (%d open)', openCount)
                        }
                        variant="ghost"
                        onClick={() => setCommentsOpen((o) => !o)}
                    >
                        <MessageSquare />
                        {openCount > 0 && (
                            <span className={cn('text-xs')}>{openCount}</span>
                        )}
                    </Button>
                )}
                {!isMobile && (
                    <Button
                        aria-label={
                            detailsOpen
                                ? __('Hide details')
                                : __('Show details')
                        }
                        aria-pressed={detailsOpen}
                        className={cn(detailsOpen && 'bg-accent')}
                        size="icon-sm"
                        title={
                            detailsOpen
                                ? __('Hide details')
                                : __('Show details')
                        }
                        variant="ghost"
                        onClick={toggleDetails}
                    >
                        <PanelRight />
                    </Button>
                )}
                <DocsItemMenu
                    align="end"
                    className={cn('size-8')}
                    // Small screens: its details in a sheet, from here.
                    extra={
                        isMobile
                            ? [
                                  ...(showComments
                                      ? [
                                            {
                                                icon: MessageSquare,
                                                label: openCount
                                                    ? __(
                                                          'Comments (%d)',
                                                          openCount,
                                                      )
                                                    : __('Comments'),
                                                onSelect: () =>
                                                    setCommentsOpen(true),
                                            },
                                        ]
                                      : []),
                                  {
                                      icon: PanelRight,
                                      label: __('Page details'),
                                      onSelect: () => setDetailsSheet(true),
                                  },
                                  versionsEntry,
                                  ...templateEntries,
                              ]
                            : [versionsEntry, ...templateEntries]
                    }
                    item={item}
                />
            </DocsHeader>

            <div className={cn('flex', 'flex-1', 'flex-wrap')}>
                {/* The page as a sheet of paper on a desk, from medium
                    screens: lighter than what's around it, in both themes,
                    as wide as the desk (beside the panel) allows. */}
                <div
                    className={cn(
                        'dark:md:bg-background',
                        'flex',
                        'flex-1',
                        'flex-col',
                        'md:bg-muted',
                        'md:px-8',
                        'md:py-8',
                        'min-w-0',
                    )}
                    data-slot="docs-desk"
                    style={{ flexBasis: '32rem' }}
                >
                    <article
                        className={cn(
                            'bg-card',
                            'dark:md:shadow-black/40',
                            'flex',
                            'flex-1',
                            'flex-col',
                            'gap-4',
                            'md:border',
                            'md:px-12',
                            'md:py-12',
                            'md:rounded-lg',
                            'md:shadow-md',
                            'min-w-0',
                            'mx-auto',
                            'px-4',
                            'py-8',
                            'w-full',
                        )}
                        data-slot="docs-sheet"
                    >
                        {current.trashed_at && (
                            <p
                                className={cn(
                                    'text-muted-foreground',
                                    'text-sm',
                                )}
                            >
                                {__('This page is in the trash.')}
                            </p>
                        )}
                        <h1
                            className={cn(
                                'font-bold',
                                'text-3xl',
                                'tracking-tight',
                                'wrap-break-word',
                            )}
                        >
                            {name}
                        </h1>
                        <Document
                            canEdit={canEdit}
                            commentOnly={commentOnly}
                            comments={showComments ? comments : undefined}
                            controlsContainer={controls}
                            documentId={current.id}
                            // The page's text, not a field: no frame.
                            editorClassName={cn(
                                'border-0',
                                'dark:bg-transparent',
                                'focus-within:ring-0',
                                'shadow-none',
                            )}
                            key={current.id}
                            placeholder={
                                canEdit
                                    ? __(
                                          'Write something, or type / for blocks…',
                                      )
                                    : ''
                            }
                            profile="page"
                            taskDefaults={
                                current.projects[0]
                                    ? { project: current.projects[0] }
                                    : null
                            }
                            onBlockHistory={setBlockEdits}
                            onEdited={(edit) =>
                                setLiveEdit((was) => ({
                                    at:
                                        edit.at ??
                                        (was?.document === current.id
                                            ? was.at
                                            : null),
                                    by:
                                        edit.by ??
                                        (was?.document === current.id
                                            ? was.by
                                            : null),
                                    document: current.id,
                                }))
                            }
                            onUnsentChange={setUnsent}
                        />
                    </article>
                </div>

                {/* Its side panels, from comments (next to the page) to
                    details, each on its own: both open, side by side. A
                    desk too narrow for them: they go under the page,
                    together. */}
                {(showCommentsPanel || showDetailsPanel) && (
                    <div
                        className={cn(
                            'flex',
                            showCommentsPanel && showDetailsPanel
                                ? 'lg:max-w-176'
                                : showCommentsPanel
                                  ? 'lg:max-w-96'
                                  : 'lg:max-w-80',
                            'min-w-0',
                            'w-full',
                        )}
                        data-slot="docs-side-panels"
                        style={{
                            flex: `1 1 ${
                                (showCommentsPanel ? 20 : 0) +
                                (showDetailsPanel ? 18 : 0)
                            }rem`,
                        }}
                    >
                        {showCommentsPanel && (
                            <aside
                                aria-label={__('Comments')}
                                className={cn(
                                    'bg-muted/20',
                                    'border-l',
                                    'min-w-0',
                                )}
                                data-slot="docs-comments-panel"
                                style={{ flex: '1 1 20rem' }}
                            >
                                {/* In sight while the page scrolls, under its
                                    header, as tall as what shows of the page
                                    (its frame aside): no jump at its end.
                                    Scrolled on its own when longer. */}
                                <div
                                    className={cn(
                                        'max-h-[calc(100dvh-4.5rem)]',
                                        'overflow-y-auto',
                                        'px-4',
                                        'py-6',
                                        'sticky',
                                        'top-13',
                                    )}
                                >
                                    {commentsPanel}
                                </div>
                            </aside>
                        )}
                        {showDetailsPanel && (
                            <aside
                                aria-label={__('Page details')}
                                className={cn(
                                    'bg-muted/20',
                                    'border-l',
                                    'min-w-0',
                                )}
                                data-slot="docs-details"
                                style={{ flex: '1 1 18rem' }}
                            >
                                {/* As the comments: in sight, scrolled on its
                                    own. */}
                                <div
                                    className={cn(
                                        'flex',
                                        'flex-col',
                                        'gap-6',
                                        'max-h-[calc(100dvh-4.5rem)]',
                                        'overflow-y-auto',
                                        'px-4',
                                        'py-6',
                                        'sticky',
                                        'top-13',
                                    )}
                                >
                                    {details}
                                </div>
                            </aside>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
};

export default DocsPage;
