import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';

import { useCompactPage } from '@busypeople/app/layouts/use-compact-page';
import { useIsWorkspaceAdmin } from '@busypeople/app/layouts/use-workspace-admin';
import {
    AccountBadge,
    AdminBadge,
} from '@busypeople/app/pages/workspace/members/account';
import { MemberAddDialog } from '@busypeople/app/pages/workspace/members/add-dialog';
import { BotMemberDetail } from '@busypeople/app/pages/workspace/members/bot-detail';
import { MemberInspector } from '@busypeople/app/pages/workspace/members/inspector';
import { fullName, memberPosition } from '@busypeople/lib/members/names';
import { memberSearchText } from '@busypeople/lib/members/search';
import { DATE_MED, formatDateTimeLocalized } from '@busypeople/lib/time/format';
import type {
    WorkspacesMembersGetKindEnum,
    WorkspacesMembersGetOrderEnum,
    WorkspacesWorkspaceMemberOutput,
} from '@busypeople/server/client/api';
import {
    Alert,
    AlertDescription,
    AlertTitle,
} from '@busypeople/ui/components/alert';
import { BotBadge } from '@busypeople/ui/components/bot-badge';
import { Button } from '@busypeople/ui/components/button';
import { Highlight } from '@busypeople/ui/components/highlight';
import { Input } from '@busypeople/ui/components/input';
import { MasterDetail } from '@busypeople/ui/components/master-detail';
import { ScrollArea } from '@busypeople/ui/components/scroll-area';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@busypeople/ui/components/select';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import {
    ToggleGroup,
    ToggleGroupItem,
} from '@busypeople/ui/components/toggle-group';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQuery from '@busypeople/ui/hooks/api/use-query';
import useAPIQueryPaginated from '@busypeople/ui/hooks/api/use-query-paginated';
import useAuth from '@busypeople/ui/hooks/auth/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import {
    useMemberErased,
    useMemberUpdates,
    useUpdatedMembers,
} from '@busypeople/ui/hooks/members/use-member';
import useMissedChanges from '@busypeople/ui/hooks/realtime/use-missed-changes';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import useWorkspaceState from '@busypeople/ui/hooks/workspace/use-state';
import { isBot, memberLabel } from '@busypeople/ui/lib/member';
import { cn } from '@busypeople/ui/lib/utils';

import { Search, UserPlus, UsersRound } from 'lucide-react';

const PAGE_SIZE = 30;

/** Wait after typing before searching. */
const SEARCH_DELAY = 300;

type Member = WorkspacesWorkspaceMemberOutput;

/**
 * The workspace's members, for its admins: a list searched and sorted on
 * the server, read page by page, and the one picked (`?id=`) in an
 * inspector beside it, in a popup when there's no room. Members are added
 * from a dialog.
 */
const WorkspaceMembers = () => {
    const { __, __n, __p, locale } = useI18N();
    const { workspaces: api } = useAPI();
    const { workspace } = useWorkspace();
    const { user } = useAuth();
    // The server's rule: an admin by membership.
    const isAdmin = useIsWorkspaceAdmin({ instanceAdmins: false });
    // A read-only workspace: members seen, none added.
    const { readOnly } = useWorkspaceState();
    const [params, setParams] = useSearchParams();
    const selected = params.get('id');
    const [text, setText] = useState('');
    const [search, setSearch] = useState('');
    const [order, setOrder] = useState<WorkspacesMembersGetOrderEnum>('name');
    // People, or the integrations' bots, apart.
    const [kind, setKind] = useState<WorkspacesMembersGetKindEnum>('person');
    const [adding, setAdding] = useState(false);
    // Opened from a link to one: shown, even narrow.
    const [popup, setPopup] = useState(() => !!params.get('id'));
    // Read again after a change.
    const [round, setRound] = useState(0);
    // The member as last changed here: shown until read again.
    const [changed, setChanged] = useState<Member | null>(null);
    const list = useRef<HTMLDivElement>(null);
    const workspaceId = workspace?.id ?? '';

    useEffect(() => {
        // From 3 characters (the server's least); below, everyone.
        const timer = setTimeout(
            () => setSearch(memberSearchText(text) ?? ''),
            SEARCH_DELAY,
        );
        return () => clearTimeout(timer);
    }, [text]);

    const { done, error, items, loading, resetKey, sentinelRef, total } =
        useAPIQueryPaginated(
            (range) =>
                isAdmin
                    ? api.workspacesMembersGet(
                          workspaceId,
                          range,
                          search || undefined,
                          undefined,
                          undefined,
                          order,
                          undefined,
                          undefined,
                          undefined,
                          undefined,
                          kind,
                      )
                    : // Not theirs to see: nothing asked.
                      Promise.resolve({
                          data: { list: [] as Member[] },
                          status: 200,
                      }),
            PAGE_SIZE,
            [api, isAdmin, kind, order, round, search, workspaceId],
            '@busypeople/app/pages/workspace/members/index:members',
        );

    // The one picked, wherever it is in the list (or not loaded yet).
    const { data: picked } = useAPIQuery(
        () =>
            isAdmin && selected
                ? api.workspacesMembersUserIdGet(workspaceId, selected)
                : Promise.resolve({ data: null }),
        [api, isAdmin, selected, workspaceId, /* effect dep */ round],
        '@busypeople/app/pages/workspace/members/index:member',
    );
    // Changed elsewhere since read: shown as they are now.
    const updated = useUpdatedMembers(workspaceId);
    const read =
        changed?.user_id === selected ? changed : (picked ?? undefined);
    const current = read && updated(read);

    const select = (id: null | string) =>
        setParams(
            (p) => {
                if (id) p.set('id', id);
                else p.delete('id');
                return p;
            },
            { replace: true },
        );

    useMissedChanges(() => setRound((r) => r + 1));

    // A bot's integration added again or set up: the frame doesn't say
    // what changed, so it is read again.
    useMemberUpdates((workspace, update) => {
        if (workspace === workspaceId && update.bot) setRound((r) => r + 1);
    });

    // A member's data erased: gone from the list, read again.
    useMemberErased((workspace, user) => {
        if (workspace !== workspaceId) return;
        if (user === selected) select(null);
        setRound((r) => r + 1);
    });

    useCompactPage({
        actions:
            isAdmin && !readOnly
                ? [
                      {
                          icon: UserPlus,
                          label: __('Add a member'),
                          onClick: () => setAdding(true),
                      },
                  ]
                : [],
        description: __('Who can use this workspace, and who manages it.'),
        title: __('Members'),
    });

    // The selection stays in view when moved with the keyboard.
    useEffect(() => {
        list.current
            ?.querySelector('[aria-selected="true"]')
            ?.scrollIntoView({ block: 'nearest' });
    }, [/* effect dep */ selected]);
    const move = (step: number) => {
        if (!items.length) return;
        const index = items.findIndex((m) => m.user_id === selected);
        const next =
            index < 0
                ? 0
                : Math.max(0, Math.min(items.length - 1, index + step));
        select(items[next].user_id);
    };

    if (!isAdmin) {
        return (
            <Alert>
                <AlertDescription>
                    {__('Only workspace admins can manage its members.')}
                </AlertDescription>
            </Alert>
        );
    }

    return (
        <>
            <MasterDetail
                detail={({ close }) =>
                    current &&
                    (isBot(current) ? (
                        <BotMemberDetail
                            key={current.user_id}
                            member={current}
                        />
                    ) : current.removed ? (
                        <Alert className={cn('m-5', 'w-auto')}>
                            <AlertDescription>
                                {__(
                                    '%s is no longer a member.',
                                    memberLabel(current),
                                )}
                            </AlertDescription>
                        </Alert>
                    ) : (
                        <MemberInspector
                            highlight={search}
                            key={current.user_id}
                            member={current}
                            self={current.user_id === user?.id}
                            onChanged={(next) => {
                                setChanged(next);
                                setRound((r) => r + 1);
                                if (!next) {
                                    select(null);
                                    close();
                                }
                            }}
                        />
                    ))
                }
                detailLabel={
                    current
                        ? memberLabel(current)
                        : __p('workspace-members', 'Member')
                }
                empty={
                    <div
                        className={cn(
                            'flex',
                            'flex-col',
                            'gap-3',
                            'items-center',
                            'justify-center',
                            'min-h-48',
                            'p-6',
                            'text-center',
                            'text-muted-foreground',
                            'text-sm',
                        )}
                    >
                        <UsersRound className={cn('size-5')} />
                        {__(
                            'Pick a member to see and change them, or add one.',
                        )}
                        {!readOnly && (
                            <Button
                                size="sm"
                                variant="outline"
                                onClick={() => setAdding(true)}
                            >
                                <UserPlus className={cn('size-4')} />
                                {__('Add a member')}
                            </Button>
                        )}
                    </div>
                }
                list={({ open }) => (
                    <div
                        className={cn(
                            '@container',
                            'bg-card',
                            'border',
                            'flex',
                            'flex-col',
                            'min-h-96',
                            'overflow-hidden',
                            'rounded-xl',
                        )}
                    >
                        <div
                            className={cn(
                                'border-b',
                                'flex',
                                'flex-wrap',
                                'gap-3',
                                'items-center',
                                'p-3',
                            )}
                        >
                            <div
                                className={cn('flex-1', 'min-w-48', 'relative')}
                            >
                                <Search
                                    aria-hidden
                                    className={cn(
                                        '-translate-y-1/2',
                                        'absolute',
                                        'left-2.5',
                                        'size-4',
                                        'text-muted-foreground',
                                        'top-1/2',
                                    )}
                                />
                                <Input
                                    aria-label={__('Search members')}
                                    className={cn('pl-8')}
                                    placeholder={
                                        kind === 'bot'
                                            ? __('Search by name or handle…')
                                            : __(
                                                  'Search by name, email or position…',
                                              )
                                    }
                                    type="search"
                                    value={text}
                                    onChange={(e) => setText(e.target.value)}
                                />
                            </div>
                            <ToggleGroup
                                aria-label={__p('members-filter', 'Kind')}
                                className={cn('shrink-0', 'text-xs')}
                                type="single"
                                value={kind}
                                onValueChange={(v) => {
                                    if (v) {
                                        setKind(
                                            v as WorkspacesMembersGetKindEnum,
                                        );
                                    }
                                }}
                            >
                                <ToggleGroupItem value="person">
                                    {__p('members-filter', 'People')}
                                </ToggleGroupItem>
                                <ToggleGroupItem value="bot">
                                    {__p('members-filter', 'Bots')}
                                </ToggleGroupItem>
                            </ToggleGroup>
                            <Select
                                value={order}
                                onValueChange={(v) =>
                                    setOrder(v as WorkspacesMembersGetOrderEnum)
                                }
                            >
                                <SelectTrigger
                                    aria-label={__('Sort')}
                                    className={cn('w-44')}
                                >
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="name">
                                        {__('By name')}
                                    </SelectItem>
                                    <SelectItem value="joined">
                                        {__('Recently joined')}
                                    </SelectItem>
                                    <SelectItem value="admins_first">
                                        {__('Admins first')}
                                    </SelectItem>
                                </SelectContent>
                            </Select>
                            {/* Those matching the search, in all. */}
                            {total !== null && (
                                <span
                                    className={cn(
                                        'ml-auto',
                                        'tabular-nums',
                                        'text-muted-foreground',
                                        'text-xs',
                                    )}
                                    data-slot="members-count"
                                >
                                    {kind === 'bot'
                                        ? __n(
                                              '%s bot',
                                              '%s bots',
                                              total,
                                              total.toLocaleString(
                                                  locale.luxonCode,
                                              ),
                                          )
                                        : __n(
                                              '%s member',
                                              '%s members',
                                              total,
                                              total.toLocaleString(
                                                  locale.luxonCode,
                                              ),
                                          )}
                                </span>
                            )}
                        </div>
                        <ScrollArea
                            className={cn('flex-1', 'min-h-0')}
                            key={resetKey}
                        >
                            <div
                                aria-activedescendant={
                                    selected ? `member-${selected}` : undefined
                                }
                                aria-label={__('Members')}
                                className={cn('outline-none', 'py-2')}
                                ref={list}
                                role="listbox"
                                tabIndex={0}
                                onKeyDown={(e) => {
                                    if (
                                        e.key === 'ArrowDown' ||
                                        e.key === 'ArrowUp'
                                    ) {
                                        e.preventDefault();
                                        move(e.key === 'ArrowDown' ? 1 : -1);
                                    } else if (e.key === 'Enter' && selected) {
                                        e.preventDefault();
                                        open();
                                    }
                                }}
                            >
                                {items.map(updated).map((m) => (
                                    <div
                                        aria-selected={m.user_id === selected}
                                        className={cn(
                                            '@md:grid-cols-[minmax(0,1fr)_auto]',
                                            '@xl:grid-cols-[minmax(0,1fr)_auto_7rem]',
                                            'aria-selected:bg-accent',
                                            'aria-selected:border-foreground',
                                            'border-l-2',
                                            'border-transparent',
                                            'cursor-pointer',
                                            'gap-3',
                                            'grid',
                                            'grid-cols-[minmax(0,1fr)]',
                                            'hover:bg-accent/60',
                                            'items-center',
                                            'px-4',
                                            'py-2',
                                            'text-sm',
                                        )}
                                        data-slot="member-row"
                                        id={`member-${m.user_id}`}
                                        key={m.user_id}
                                        role="option"
                                        onClick={() => {
                                            select(m.user_id);
                                            list.current?.focus();
                                            open();
                                        }}
                                    >
                                        <span
                                            className={cn(
                                                'flex',
                                                'flex-col',
                                                'min-w-0',
                                            )}
                                        >
                                            <span
                                                className={cn(
                                                    'flex',
                                                    'gap-1.5',
                                                    'items-baseline',
                                                    'min-w-0',
                                                )}
                                            >
                                                <span
                                                    className={cn(
                                                        'font-medium',
                                                        'truncate',
                                                    )}
                                                >
                                                    <Highlight
                                                        query={search}
                                                        text={
                                                            fullName(m) ||
                                                            memberLabel(m)
                                                        }
                                                    />
                                                </span>
                                                {fullName(m) && m.nickname && (
                                                    <span
                                                        className={cn(
                                                            'min-w-0',
                                                            'text-muted-foreground',
                                                            'truncate',
                                                        )}
                                                        data-slot="member-nickname"
                                                    >
                                                        <Highlight
                                                            query={search}
                                                            text={m.nickname}
                                                        />
                                                    </span>
                                                )}
                                                {isBot(m) && (
                                                    <BotBadge
                                                        className={cn(
                                                            'self-center',
                                                        )}
                                                        removed={m.bot.removed}
                                                    />
                                                )}
                                                {m.user_id === user?.id && (
                                                    <span
                                                        className={cn(
                                                            'shrink-0',
                                                            'text-muted-foreground',
                                                            'text-xs',
                                                        )}
                                                    >
                                                        {__('You')}
                                                    </span>
                                                )}
                                            </span>
                                            {memberPosition(m) && (
                                                <span
                                                    className={cn(
                                                        'text-muted-foreground',
                                                        'text-xs',
                                                        'truncate',
                                                    )}
                                                    data-slot="member-position"
                                                    title={memberPosition(m)}
                                                >
                                                    <Highlight
                                                        query={search}
                                                        text={memberPosition(m)}
                                                    />
                                                </span>
                                            )}
                                            <span
                                                className={cn(
                                                    'text-muted-foreground',
                                                    'text-xs',
                                                    'truncate',
                                                )}
                                                title={
                                                    m.bot
                                                        ? `@${m.bot.handle}`
                                                        : m.email
                                                }
                                            >
                                                <Highlight
                                                    query={search}
                                                    text={
                                                        m.bot
                                                            ? `@${m.bot.handle}`
                                                            : m.email
                                                    }
                                                />
                                            </span>
                                        </span>
                                        <span
                                            className={cn(
                                                '@md:flex',
                                                'flex-wrap',
                                                'gap-1.5',
                                                'hidden',
                                                'justify-end',
                                            )}
                                        >
                                            {m.is_admin && <AdminBadge />}
                                            {!isBot(m) && (
                                                <AccountBadge
                                                    account={m.account}
                                                />
                                            )}
                                        </span>
                                        <span
                                            className={cn(
                                                '@xl:block',
                                                'hidden',
                                                'tabular-nums',
                                                'text-muted-foreground',
                                                'text-right',
                                                'text-xs',
                                            )}
                                            title={__('Joined')}
                                        >
                                            {formatDateTimeLocalized(
                                                m.since,
                                                locale,
                                                DATE_MED,
                                            )}
                                        </span>
                                    </div>
                                ))}
                                {loading &&
                                    Array.from({ length: 5 }, (_, i) => (
                                        <div
                                            className={cn('px-4', 'py-2')}
                                            key={`skeleton_${i}`}
                                        >
                                            <Skeleton className={cn('h-8')} />
                                        </div>
                                    ))}
                                {!loading && !error && items.length === 0 && (
                                    <p
                                        className={cn(
                                            'p-6',
                                            'text-center',
                                            'text-muted-foreground',
                                            'text-sm',
                                        )}
                                    >
                                        {kind === 'bot'
                                            ? __(
                                                  'No bots. Bots join with the integrations added to the workspace.',
                                              )
                                            : __('No members match.')}
                                    </p>
                                )}
                                {error && (
                                    <Alert
                                        className={cn('m-3', 'w-auto')}
                                        variant="destructive"
                                    >
                                        <AlertTitle>{__('Error')}</AlertTitle>
                                        <AlertDescription>
                                            {__(
                                                'An error occurred while loading members.',
                                            )}
                                        </AlertDescription>
                                    </Alert>
                                )}
                                {!done && (
                                    <div
                                        className={cn('h-1')}
                                        ref={sentinelRef}
                                    />
                                )}
                            </div>
                        </ScrollArea>
                    </div>
                )}
                popup={popup}
                onPopupChange={setPopup}
            />
            <MemberAddDialog
                open={adding}
                onAdded={(member) => {
                    setChanged(member);
                    setRound((r) => r + 1);
                    select(member.user_id);
                }}
                onOpenChange={setAdding}
            />
        </>
    );
};

export default WorkspaceMembers;
