import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';

import { useCompactPage } from '@busypeople/app/layouts/use-compact-page';
import { UserInspector } from '@busypeople/app/pages/admin/users/inspector';
import type { IUserInvitation } from '@busypeople/app/pages/admin/users/invitation';
import type { UsersGetOrderEnum } from '@busypeople/server/client/api';
import {
    Alert,
    AlertDescription,
    AlertTitle,
} from '@busypeople/ui/components/alert';
import { Badge } from '@busypeople/ui/components/badge';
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
import useAPIQueryAll from '@busypeople/ui/hooks/api/use-query-all';
import useAPIQueryPaginated from '@busypeople/ui/hooks/api/use-query-paginated';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

import {
    Bot,
    Plus,
    Search,
    Shield,
    User,
    Users as UsersIcon,
} from 'lucide-react';

const PAGE_SIZE = 20;

/** The `id` of a user being created. */
const NEW = 'new';

/** The sort choices of the list: the server's order first. */
type Sort = 'active' | 'creation' | 'email' | 'email-desc' | 'role';

const sortQuery = (
    sort: Sort,
): { desc: boolean; order: UsersGetOrderEnum | undefined } => {
    switch (sort) {
        case 'email':
            return { desc: false, order: 'email' };
        case 'email-desc':
            return { desc: true, order: 'email' };
        case 'role':
            return { desc: false, order: 'role' };
        case 'active':
            return { desc: false, order: 'active' };
        default:
            return { desc: false, order: undefined };
    }
};

/**
 * The users of the instance as a list (searched and filtered on the
 * server, read page by page), and the one picked, or a new one, in an
 * inspector beside it: in a popup when there's no room. `?id=` is the one
 * open, `new` for a new one.
 */
const Users = () => {
    const { __, __n, __p, locale } = useI18N();
    const { users: usersApi, workspaces: wsApi } = useAPI();
    const [params, setParams] = useSearchParams();
    const selected = params.get('id');
    const [text, setText] = useState('');
    const [search, setSearch] = useState('');
    const [workspace, setWorkspace] = useState<null | string>(null);
    const [sort, setSort] = useState<Sort>('creation');
    // The integrations' bots, instead of people.
    const [bots, setBots] = useState(false);
    // Opened from a link to one (or to a new one): shown, even when narrow.
    const [popup, setPopup] = useState(() => !!params.get('id'));
    // A user just created, and their invitation.
    const [created, setCreated] = useState<{
        id: string;
        invitation: IUserInvitation;
    } | null>(null);
    // Read again after a change.
    const [round, setRound] = useState(0);
    const list = useRef<HTMLDivElement>(null);

    const { items: workspacesList } = useAPIQueryAll(
        (range) => wsApi.workspacesGet(range),
        [wsApi],
        '@busypeople/app/pages/admin/users/index:workspaces',
    );

    const { desc, order } = sortQuery(sort);
    const { done, error, items, loading, resetKey, sentinelRef, total } =
        useAPIQueryPaginated(
            (range) =>
                usersApi.usersGet(
                    range,
                    search || undefined,
                    workspace,
                    order,
                    desc || undefined,
                    bots || undefined,
                ),
            PAGE_SIZE,
            [usersApi, search, workspace, order, desc, bots, round],
            '@busypeople/app/pages/admin/users/index:users',
        );

    const select = (id: null | string) =>
        setParams(
            (p) => {
                if (id) p.set('id', id);
                else p.delete('id');
                return p;
            },
            { replace: true },
        );
    const create = () => {
        select(NEW);
        setPopup(true);
    };

    useCompactPage({
        actions: [{ icon: Plus, label: __('Create'), onClick: create }],
        description: __('Manage users registered on this instance.'),
        title: __('Users'),
    });

    const current = items.find((u) => u.id === selected);

    // The selection stays in view when moved with the keyboard.
    useEffect(() => {
        list.current
            ?.querySelector('[aria-selected="true"]')
            ?.scrollIntoView({ block: 'nearest' });
    }, [/* effect dep */ selected]);
    const move = (step: number) => {
        if (!items.length) return;
        const index = items.findIndex((u) => u.id === selected);
        const next =
            index < 0
                ? 0
                : Math.max(0, Math.min(items.length - 1, index + step));
        select(items[next].id);
    };

    return (
        <MasterDetail
            detail={({ close }) =>
                selected && (
                    <UserInspector
                        highlight={search}
                        id={selected === NEW ? null : selected}
                        invitation={
                            created?.id === selected
                                ? created.invitation
                                : undefined
                        }
                        key={selected}
                        onCreated={(id, invitation) => {
                            setCreated({ id, invitation });
                            setRound((r) => r + 1);
                            select(id);
                        }}
                        onSaved={() => {
                            setRound((r) => r + 1);
                            close();
                        }}
                    />
                )
            }
            detailLabel={
                selected === NEW
                    ? __('New user')
                    : (current?.email ?? __('User'))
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
                    <UsersIcon className={cn('size-5')} />
                    {__('Pick a user to change it, or create one.')}
                    <Button size="sm" variant="outline" onClick={create}>
                        <Plus className={cn('size-4')} />
                        {__('New user')}
                    </Button>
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
                            className={cn(
                                'flex',
                                'flex-1',
                                'gap-2',
                                'min-w-48',
                            )}
                        >
                            <Input
                                aria-label={__('Search users')}
                                className={cn('flex-1')}
                                clearable
                                placeholder={__('Search by email ...')}
                                type="text"
                                value={text}
                                onChange={(e) => setText(e.target.value)}
                                onClear={() => setSearch('')}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter') setSearch(text);
                                }}
                            />
                            <Button
                                aria-label={__('Search')}
                                size="icon"
                                variant="outline"
                                onClick={() => setSearch(text)}
                            >
                                <Search className={cn('size-4')} />
                            </Button>
                        </div>
                        <Select
                            value={workspace ?? 'all'}
                            onValueChange={(v) =>
                                setWorkspace(v === 'all' ? null : v)
                            }
                        >
                            <SelectTrigger
                                aria-label={__('Workspace')}
                                className={cn('w-44')}
                            >
                                <SelectValue
                                    placeholder={__('All workspaces')}
                                />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">
                                    {__('All workspaces')}
                                </SelectItem>
                                {workspacesList.map((ws) => (
                                    <SelectItem key={ws.id} value={ws.id}>
                                        {ws.name}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                        <ToggleGroup
                            aria-label={__p('users-filter', 'Kind')}
                            className={cn('shrink-0', 'text-xs')}
                            type="single"
                            value={bots ? 'bot' : 'person'}
                            onValueChange={(v) => {
                                if (v) setBots(v === 'bot');
                            }}
                        >
                            <ToggleGroupItem value="person">
                                {__p('users-filter', 'People')}
                            </ToggleGroupItem>
                            <ToggleGroupItem value="bot">
                                {__p('users-filter', 'Bots')}
                            </ToggleGroupItem>
                        </ToggleGroup>
                        <Select
                            value={sort}
                            onValueChange={(v) => setSort(v as Sort)}
                        >
                            <SelectTrigger
                                aria-label={__('Sort')}
                                className={cn('w-44')}
                            >
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="creation">
                                    {__('Default order')}
                                </SelectItem>
                                <SelectItem value="email">
                                    {__('Email, A to Z')}
                                </SelectItem>
                                <SelectItem value="email-desc">
                                    {__('Email, Z to A')}
                                </SelectItem>
                                <SelectItem value="role">
                                    {__('By role')}
                                </SelectItem>
                                <SelectItem value="active">
                                    {__('By status')}
                                </SelectItem>
                            </SelectContent>
                        </Select>
                        {/* Those matching the search and filter, in all. */}
                        {total !== null && (
                            <span
                                className={cn(
                                    'ml-auto',
                                    'tabular-nums',
                                    'text-muted-foreground',
                                    'text-xs',
                                )}
                                data-slot="users-count"
                            >
                                {__n(
                                    '%s user',
                                    '%s users',
                                    total,
                                    total.toLocaleString(locale.luxonCode),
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
                                current ? `user-${current.id}` : undefined
                            }
                            aria-label={__('Users')}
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
                            {items.map((u) => (
                                <div
                                    aria-selected={u.id === selected}
                                    className={cn(
                                        '@md:grid-cols-[minmax(0,1fr)_5rem_5.5rem]',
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
                                    data-slot="user-row"
                                    id={`user-${u.id}`}
                                    key={u.id}
                                    role="option"
                                    onClick={() => {
                                        select(u.id);
                                        list.current?.focus();
                                        open();
                                    }}
                                >
                                    <span
                                        className={cn(
                                            'flex',
                                            'gap-2',
                                            'items-center',
                                            'min-w-0',
                                        )}
                                    >
                                        {u.kind === 'bot' ? (
                                            <Bot
                                                aria-hidden
                                                className={cn(
                                                    'shrink-0',
                                                    'size-4',
                                                    'text-muted-foreground',
                                                )}
                                            />
                                        ) : u.instance_admin ? (
                                            <Shield
                                                aria-hidden
                                                className={cn(
                                                    'shrink-0',
                                                    'size-4',
                                                    'text-muted-foreground',
                                                )}
                                            />
                                        ) : (
                                            <User
                                                aria-hidden
                                                className={cn(
                                                    'shrink-0',
                                                    'size-4',
                                                    'text-muted-foreground',
                                                )}
                                            />
                                        )}
                                        <span
                                            className={cn(
                                                'font-medium',
                                                'truncate',
                                            )}
                                            title={u.email}
                                        >
                                            <Highlight
                                                query={search}
                                                text={u.email}
                                            />
                                        </span>
                                    </span>
                                    {/* Room enough: its role and status too. */}
                                    <span className={cn('@md:block', 'hidden')}>
                                        <Badge
                                            variant={
                                                u.instance_admin
                                                    ? 'default'
                                                    : 'secondary'
                                            }
                                        >
                                            {u.kind === 'bot'
                                                ? __p('member-kind', 'Bot')
                                                : u.instance_admin
                                                  ? __('Admin')
                                                  : __('User')}
                                        </Badge>
                                    </span>
                                    <span
                                        className={cn(
                                            '@md:block',
                                            'hidden',
                                            'text-right',
                                        )}
                                    >
                                        <Badge
                                            variant={
                                                u.active || !u.password
                                                    ? 'outline'
                                                    : 'destructive'
                                            }
                                        >
                                            {u.active
                                                ? __('Active')
                                                : u.password
                                                  ? __('Inactive')
                                                  : // Invited, no password chosen yet.
                                                    __p(
                                                        'user-account',
                                                        'Pending',
                                                    )}
                                        </Badge>
                                    </span>
                                </div>
                            ))}
                            {loading &&
                                Array.from({ length: 5 }, (_, i) => (
                                    <div
                                        className={cn('px-4', 'py-2')}
                                        key={`skeleton_${i}`}
                                    >
                                        <Skeleton className={cn('h-4')} />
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
                                    {__('No users found.')}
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
                                            'An error occurred while loading users.',
                                        )}
                                    </AlertDescription>
                                </Alert>
                            )}
                            {!done && (
                                <div className={cn('h-1')} ref={sentinelRef} />
                            )}
                        </div>
                    </ScrollArea>
                </div>
            )}
            popup={popup}
            onPopupChange={setPopup}
        />
    );
};

export default Users;
