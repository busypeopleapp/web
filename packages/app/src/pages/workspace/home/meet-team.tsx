import * as React from 'react';
import { Link } from 'react-router';

import { useIsWorkspaceAdmin } from '@busypeople/app/layouts/use-workspace-admin';
import { projectPath } from '@busypeople/app/pages/workspace/projects/project-tab';
import { memberPosition } from '@busypeople/lib/members/names';
import type {
    HomeTeamOutput,
    WorkspacesWorkspaceMemberOutput as Member,
} from '@busypeople/server/client/api';
import { Button } from '@busypeople/ui/components/button';
import {
    Card,
    CardAction,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@busypeople/ui/components/card';
import {
    Collapsible,
    CollapsibleContent,
    CollapsibleTrigger,
} from '@busypeople/ui/components/collapsible';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '@busypeople/ui/components/dialog';
import { ScrollArea } from '@busypeople/ui/components/scroll-area';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import { UserAvatar, UserHoverCard } from '@busypeople/ui/components/user';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQuery from '@busypeople/ui/hooks/api/use-query';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { useUpdatedMembers } from '@busypeople/ui/hooks/members/use-member';
import { useMemberDisplayName } from '@busypeople/ui/hooks/members/use-member';
import useMissedChanges from '@busypeople/ui/hooks/realtime/use-missed-changes';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

import { ChevronRight, FolderOpen, Group } from 'lucide-react';

/** How many teammates the card shows. */
const SHOWN = 5;

/**
 * For a newcomer: the people they work with, from their groups and
 * projects, those sharing the most first, each to hover (their time, when
 * both are free) or write to. "Everyone" opens each group and project with
 * all its members.
 */
export function MeetTeamCard() {
    const { __ } = useI18N();
    const { home: api } = useAPI();
    const { workspace } = useWorkspace();
    const [open, setOpen] = React.useState(false);
    const [round, setRound] = React.useState(0);
    useMissedChanges(() => setRound((r) => r + 1));
    const { data: read } = useAPIQuery(
        () =>
            workspace
                ? api.homeTeamGet(workspace.id)
                : Promise.resolve({ data: null }),
        [api, workspace, /* effect dep */ round],
        '@busypeople/app/pages/workspace/home:meet-team',
    );
    // Names and positions changed since read: as they are now.
    const updated = useUpdatedMembers(workspace?.id);
    const data = read && {
        groups: read.groups.map((g) => ({
            ...g,
            members: g.members.map(updated),
        })),
        people: read.people.map(updated),
        projects: read.projects.map((p) => ({
            ...p,
            members: p.members.map(updated),
        })),
    };
    const empty =
        !!data &&
        !data.people.length &&
        !data.groups.length &&
        !data.projects.length;

    return (
        <Card className={cn('gap-3', 'min-w-0')}>
            <CardHeader>
                <CardTitle className={cn('self-center', 'text-base')}>
                    {__('Meet your team')}
                </CardTitle>
                <CardDescription className={cn('col-span-full')}>
                    {__(
                        'Try it: hover a name. This is how you see anyone’s time, when you’re both free, and write to them, wherever their name shows in BusyPeople.',
                    )}
                </CardDescription>
                {data && !empty && (
                    // On the title's row: the description below keeps the
                    // whole width.
                    <CardAction className={cn('row-span-1', 'self-center')}>
                        <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setOpen(true)}
                        >
                            {__('Everyone you’ll work with')}
                        </Button>
                    </CardAction>
                )}
            </CardHeader>
            <CardContent>
                {!data ? (
                    <div className={cn('flex', 'flex-col', 'gap-2')}>
                        <Skeleton className={cn('h-8')} />
                        <Skeleton className={cn('h-8')} />
                    </div>
                ) : empty ? (
                    <p className={cn('text-muted-foreground', 'text-sm')}>
                        {__('You’re not in any group or project yet.')}
                    </p>
                ) : (
                    <ul className={cn('flex', 'flex-col')}>
                        {data.people.slice(0, SHOWN).map((m) => (
                            <PersonRow key={m.user_id} member={m} />
                        ))}
                    </ul>
                )}
            </CardContent>
            {data && (
                <Dialog open={open} onOpenChange={setOpen}>
                    <DialogContent className={cn('sm:max-w-2xl')}>
                        <DialogHeader>
                            <DialogTitle>{__('Your team')}</DialogTitle>
                            <DialogDescription>
                                {__('The people of your groups and projects.')}
                            </DialogDescription>
                        </DialogHeader>
                        <ScrollArea className={cn('max-h-[70vh]', 'pr-3')}>
                            <TeamSections team={data} />
                        </ScrollArea>
                    </DialogContent>
                </Dialog>
            )}
        </Card>
    );
}

/** A teammate: their card on hover, a button to write to them. */
function PersonRow({ member: m }: { member: Member }) {
    const { __ } = useI18N();
    const { workspaces: api } = useAPI();
    const { workspace } = useWorkspace();
    const displayName = useMemberDisplayName();
    const workspaceId = workspace?.id ?? '';
    return (
        <li className={cn('flex', 'gap-2', 'items-center', 'py-1')}>
            <UserHoverCard api={api} id={m.user_id} workspaceId={workspaceId}>
                <span
                    className={cn(
                        'cursor-pointer',
                        'flex',
                        'flex-1',
                        'gap-2',
                        'items-center',
                        'min-w-0',
                    )}
                >
                    <UserAvatar
                        api={api}
                        id={m.user_id}
                        presence
                        size="sm"
                        workspaceId={workspaceId}
                    />
                    <span className={cn('flex', 'flex-col', 'min-w-0')}>
                        <span className={cn('text-sm', 'truncate')}>
                            {displayName(m)}
                        </span>
                        {memberPosition(m) && (
                            <span
                                className={cn(
                                    'text-muted-foreground',
                                    'text-xs',
                                    'truncate',
                                )}
                            >
                                {memberPosition(m)}
                            </span>
                        )}
                    </span>
                </span>
            </UserHoverCard>
            <Button asChild size="sm" variant="outline">
                <Link to={`/chats/with/${encodeURIComponent(m.user_id)}`}>
                    {__('Message')}
                </Link>
            </Button>
        </li>
    );
}

interface ITeamSection {
    href?: string;
    icon: typeof Group;
    id: string;
    members: Member[];
    members_count: number;
    name: string;
}

/** Each group, then each project, folded, with all its members. */
function TeamSections({ team }: { team: HomeTeamOutput }) {
    const { __ } = useI18N();
    // The groups page is the admins'.
    const isAdmin = useIsWorkspaceAdmin({ instanceAdmins: false });
    const groups: ITeamSection[] = team.groups.map((g) => ({
        ...g,
        href: isAdmin
            ? `/workspace/groups?id=${encodeURIComponent(g.id)}`
            : undefined,
        icon: Group,
    }));
    const projects: ITeamSection[] = team.projects.map((p) => ({
        ...p,
        href: projectPath(p.slug),
        icon: FolderOpen,
    }));
    return (
        <div className={cn('flex', 'flex-col', 'gap-5')}>
            {[
                { list: groups, title: __('Groups') },
                { list: projects, title: __('Projects') },
            ]
                .filter(({ list }) => list.length)
                .map(({ list, title }) => (
                    <section
                        className={cn('flex', 'flex-col', 'gap-1')}
                        key={title}
                    >
                        <h3
                            className={cn(
                                'font-medium',
                                'text-muted-foreground',
                                'text-xs',
                                'uppercase',
                            )}
                        >
                            {title}
                        </h3>
                        {list.map((s) => (
                            <TeamSection key={s.id} section={s} />
                        ))}
                    </section>
                ))}
        </div>
    );
}

/** A group or project, folded until opened. */
function TeamSection({ section: s }: { section: ITeamSection }) {
    const { __n, __p } = useI18N();
    const more = s.members_count - s.members.length;
    const Icon = s.icon;
    return (
        <Collapsible className={cn('group/team')}>
            <div className={cn('flex', 'gap-2', 'items-center')}>
                <CollapsibleTrigger
                    className={cn(
                        '-mx-2',
                        'flex',
                        'flex-1',
                        'gap-2',
                        'hover:bg-accent',
                        'items-center',
                        'min-w-0',
                        'px-2',
                        'py-1.5',
                        'rounded-md',
                        'text-left',
                        'text-sm',
                    )}
                >
                    <ChevronRight
                        aria-hidden
                        className={cn(
                            'group-data-[state=open]/team:rotate-90',
                            'shrink-0',
                            'size-4',
                            'text-muted-foreground',
                            'transition-transform',
                        )}
                    />
                    <Icon
                        aria-hidden
                        className={cn(
                            'shrink-0',
                            'size-4',
                            'text-muted-foreground',
                        )}
                    />
                    <span className={cn('font-medium', 'truncate')}>
                        {s.name}
                    </span>
                    <span
                        className={cn(
                            'shrink-0',
                            'tabular-nums',
                            'text-muted-foreground',
                            'text-xs',
                        )}
                    >
                        {__n(
                            '%d member',
                            '%d members',
                            s.members_count,
                            s.members_count,
                        )}
                    </span>
                </CollapsibleTrigger>
                {s.href && (
                    <Button asChild size="sm" variant="ghost">
                        <Link to={s.href}>{__p('team-section', 'Open')}</Link>
                    </Button>
                )}
            </div>
            <CollapsibleContent>
                <ul
                    className={cn(
                        'gap-x-4',
                        'grid',
                        'pb-2',
                        'pl-6',
                        'sm:grid-cols-2',
                    )}
                >
                    {s.members.map((m) => (
                        <PersonRow key={m.user_id} member={m} />
                    ))}
                </ul>
                {more > 0 && (
                    <p
                        className={cn(
                            'pb-2',
                            'pl-6',
                            'text-muted-foreground',
                            'text-xs',
                        )}
                    >
                        {__n('+%d more', '+%d more', more, more)}
                    </p>
                )}
            </CollapsibleContent>
        </Collapsible>
    );
}
