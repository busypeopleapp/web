import * as React from 'react';

import debounce from '@busypeople/lib/async/debounce';
import { describeError } from '@busypeople/lib/error/describe';
import { memberPosition } from '@busypeople/lib/members/names';
import { matchesShownNames, shownNames } from '@busypeople/lib/members/naming';
import { memberSearchText } from '@busypeople/lib/members/search';
import type { WorkspacesWorkspaceMemberOutput } from '@busypeople/server/client/api';
import { BotBadge } from '@busypeople/ui/components/bot-badge';
import { Highlight } from '@busypeople/ui/components/highlight';
import { Input } from '@busypeople/ui/components/input';
import { MemberPicture } from '@busypeople/ui/components/member-picture';
import {
    Popover,
    PopoverAnchor,
    PopoverContent,
} from '@busypeople/ui/components/popover';
import useAPI from '@busypeople/ui/hooks/api/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import {
    useMemberErased,
    useMemberDisplayName,
} from '@busypeople/ui/hooks/members/use-member';
import useWorkspaceSettings from '@busypeople/ui/hooks/workspace-settings/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

const MAX_RESULTS = 5;
const DEBOUNCE_MS = 250;

/**
 * A picked member: the fields workspace and project members share (a
 * project member's `is_admin` is about the project).
 */
type Member = Pick<
    WorkspacesWorkspaceMemberOutput,
    | 'email'
    | 'first_name'
    | 'is_admin'
    | 'last_name'
    | 'nickname'
    | 'position'
    | 'since'
    | 'title'
    | 'user_id'
> &
    Partial<Pick<WorkspacesWorkspaceMemberOutput, 'bot' | 'kind'>>;

interface IWorkspaceUserPickerProps {
    /**
     * Filter the search by admin status. `true` returns only admins,
     * `false` returns only non-admins, `undefined` returns both. When
     * `project` is set, the filter applies to project admins; otherwise to
     * workspace admins.
     */
    admin?: boolean;
    /**
     * Offers only the bots that can be invited to a call (a workspace
     * search only); none from an older server, which doesn't say.
     */
    canJoinCalls?: boolean;
    /**
     * Additional CSS class names applied to the input.
     */
    className?: string;
    /**
     * Disables the input.
     */
    disabled?: boolean;
    /**
     * Members not to offer: already picked, or already in. Left out by the
     * server for a workspace search (up to 100), and here in any case.
     */
    exclude?: string[];
    /**
     * The input's id, for a label's `htmlFor`.
     */
    id?: string;
    /**
     * Offers people only (`person`: assignees, guests, groups, private
     * chats…) or bots only; both when left out.
     */
    kind?: 'bot' | 'person';
    /**
     * Leaves out the members already in this group, project, project group
     * or chat (a workspace search only): the server filters them, so the
     * list fills with the others. A project's members include those its
     * group gives.
     */
    notIn?: {
        chat?: string;
        group?: string;
        project?: string;
        projectGroup?: string;
    };
    /**
     * Callback invoked when the user picks a member from the dropdown. The
     * input is cleared after a selection.
     */
    onPicked: (user: Member) => void;
    /**
     * Placeholder text shown in the input.
     */
    placeholder?: string;
    /**
     * Optional project identifier. When set, the search lists members of
     * this project via `projectsIdMembersGet`; otherwise it searches all
     * workspace members via `workspacesMembersGet`.
     */
    project?: string;
}

/**
 * A member as found: their nickname then their full name when they have
 * both, else the one they have (their email for none), with what was
 * searched marked where the search looks (the nickname, first and last
 * names; not the civility).
 */
function MemberNames({ member, query }: { member: Member; query: string }) {
    const nick = member.nickname?.trim();
    const parts: { marked: boolean; text: string }[] = [
        { marked: false, text: member.title?.trim() ?? '' },
        { marked: true, text: member.first_name?.trim() ?? '' },
        { marked: true, text: member.last_name?.trim() ?? '' },
    ].filter((p) => p.text);
    const full = parts.map((p, i) => (
        <React.Fragment key={i}>
            {i > 0 && ' '}
            {p.marked ? (
                <Highlight query={query} text={p.text} words />
            ) : (
                p.text
            )}
        </React.Fragment>
    ));
    // What they do, after their names (searched too).
    const position = memberPosition(member);
    const role = position && (
        <span
            className={cn('font-normal', 'text-muted-foreground')}
            data-slot="workspace-user-picker-position"
        >
            {' · '}
            <Highlight query={query} text={position} words />
        </span>
    );
    if (!nick && !parts.length) {
        return (
            <>
                <Highlight query={query} text={member.email} words />
                {role}
            </>
        );
    }
    return (
        <>
            {nick ? <Highlight query={query} text={nick} words /> : full}
            {nick && parts.length > 0 && (
                <span className={cn('font-normal', 'text-muted-foreground')}>
                    {' · '}
                    {full}
                </span>
            )}
            {role}
        </>
    );
}

/**
 * Autocomplete input that searches workspace members via
 * {@link WorkspacesApi.workspacesMembersGet | workspacesMembersGet}.
 *
 * Once the user has typed at least 3 characters, the value is sent as the
 * `text` query (debounced) and up to 5 matching members are shown in a
 * dropdown, the words typed marked in their names and email. Picking a member fires `onPicked` with the full member object and
 * clears the input.
 *
 * The dropdown is portaled, so a scrolling container (a dialog, a sheet)
 * doesn't clip it. Escape or a click outside closes it until the text
 * changes.
 */
function WorkspaceUserPicker({
    admin,
    canJoinCalls,
    className,
    disabled,
    exclude,
    id,
    kind,
    notIn,
    onPicked,
    placeholder,
    project,
}: IWorkspaceUserPickerProps) {
    const { __ } = useI18N();
    const nameOf = useMemberDisplayName();
    // Names the workspace doesn't use: not shown, not matched.
    const { members: naming } = useWorkspaceSettings();
    const { projects: projectsApi, workspaces: workspacesApi } = useAPI();
    const { workspace } = useWorkspace();
    const { getLogger } = useLogger();

    const debounceName = `workspace-user-picker:${React.useId()}`;

    const [text, setText] = React.useState('');
    const [results, setResults] = React.useState<Member[]>([]);
    const [loading, setLoading] = React.useState(false);
    const [dismissed, setDismissed] = React.useState(false);
    const anchorRef = React.useRef<HTMLDivElement>(null);

    const trimmed = text.trim();
    const shouldSearch = !!memberSearchText(trimmed);
    // As keys: the arrays and objects change identity on every render.
    const excluded = (exclude ?? []).join(',');
    const notInGroup = notIn?.group;
    const notInProject = notIn?.project;
    const notInProjectGroup = notIn?.projectGroup;
    const notInChat = notIn?.chat;

    React.useEffect(() => {
        if (!shouldSearch) {
            setResults([]);
            setLoading(false);
            return;
        }
        if (!workspace) {
            setResults([]);
            setLoading(false);
            return;
        }
        const controller = new AbortController();
        setLoading(true);
        debounce(
            debounceName,
            () => {
                const range = `items=0-${MAX_RESULTS - 1}`;
                const request = project
                    ? projectsApi.projectsIdMembersGet(
                          workspace.id,
                          project,
                          range,
                          trimmed,
                          undefined,
                          undefined,
                          admin,
                          undefined,
                          { signal: controller.signal },
                      )
                    : workspacesApi.workspacesMembersGet(
                          workspace.id,
                          range,
                          trimmed,
                          undefined,
                          admin,
                          undefined,
                          notInGroup,
                          notInProject,
                          notInProjectGroup,
                          notInChat,
                          kind,
                          canJoinCalls || undefined,
                          excluded
                              ? excluded.split(',').slice(0, 100)
                              : undefined,
                          { signal: controller.signal },
                      );
                request
                    .then((res) => {
                        if (controller.signal.aborted) {
                            return;
                        }
                        // Also here: a project search can't exclude, and
                        // past 100 ids the server only gets the first.
                        const left = new Set(excluded.split(','));
                        setResults(
                            res.data.list
                                .filter((m) => !left.has(m.user_id))
                                .filter(
                                    (m: Member) =>
                                        !canJoinCalls || m.bot?.can_join_calls,
                                )
                                // A project search can't filter them.
                                .filter(
                                    (m: Member) =>
                                        !kind || (m.kind ?? 'person') === kind,
                                ),
                        );
                        setLoading(false);
                    })
                    .catch((err: unknown) => {
                        if (controller.signal.aborted) {
                            return;
                        }
                        getLogger(
                            '@busypeople/ui/components/ui/workspace-user-picker:useEffect',
                        ).warn(
                            'failed to search members, results not updated',
                            {
                                error: describeError(err),
                                projectId: project,
                                workspaceId: workspace.id,
                            },
                        );
                        setLoading(false);
                    });
            },
            DEBOUNCE_MS,
            controller.signal,
        );
        return () => {
            controller.abort();
        };
    }, [
        admin,
        canJoinCalls,
        excluded,
        kind,
        notInChat,
        notInGroup,
        notInProject,
        notInProjectGroup,
        trimmed,
        workspace,
        project,
        projectsApi,
        workspacesApi,
        shouldSearch,
        debounceName,
        getLogger,
    ]);

    // A member's data erased: not offered any more, at once.
    useMemberErased((erasedIn, user) => {
        if (erasedIn !== workspace?.id) return;
        setResults((r) =>
            r.some((m) => m.user_id === user)
                ? r.filter((m) => m.user_id !== user)
                : r,
        );
    });

    const shownResults = results
        // Not found through a nickname it doesn't use.
        .filter(
            (m) =>
                // A bot's: by its handle.
                m.kind === 'bot' ||
                naming.nicknames ||
                matchesShownNames(m, trimmed, naming),
        )
        .map((m) => shownNames(m, naming));

    const select = (member: Member) => {
        onPicked(member);
        setText('');
        setResults([]);
    };

    return (
        <Popover
            open={shouldSearch && !dismissed && !disabled}
            onOpenChange={(open) => {
                if (!open) setDismissed(true);
            }}
        >
            <PopoverAnchor asChild>
                <div
                    className={cn('w-full')}
                    data-slot="workspace-user-picker"
                    ref={anchorRef}
                >
                    <Input
                        className={className}
                        disabled={disabled}
                        id={id}
                        placeholder={
                            placeholder ?? __('Search workspace member...')
                        }
                        type="text"
                        value={text}
                        onChange={(e) => {
                            setText(e.target.value);
                            setDismissed(false);
                        }}
                    />
                </div>
            </PopoverAnchor>
            <PopoverContent
                align="start"
                className={cn('p-0', 'w-(--radix-popover-trigger-width)')}
                data-slot="workspace-user-picker-dropdown"
                // Typing goes on in the input.
                onInteractOutside={(e) => {
                    if (anchorRef.current?.contains(e.target as Node)) {
                        e.preventDefault();
                    }
                }}
                onOpenAutoFocus={(e) => e.preventDefault()}
            >
                {loading ? (
                    <p
                        className={cn(
                            'p-3',
                            'text-muted-foreground',
                            'text-sm',
                        )}
                        data-slot="workspace-user-picker-loading"
                    >
                        {__('Loading...')}
                    </p>
                ) : shownResults.length === 0 ? (
                    <p
                        className={cn(
                            'p-3',
                            'text-muted-foreground',
                            'text-sm',
                        )}
                        data-slot="workspace-user-picker-empty"
                    >
                        {__('No member found.')}
                    </p>
                ) : (
                    <ul
                        className={cn('flex', 'flex-col', 'p-1')}
                        data-slot="workspace-user-picker-list"
                    >
                        {shownResults.map((m) => (
                            <li key={m.user_id}>
                                <button
                                    className={cn(
                                        'flex',
                                        'flex-col',
                                        'gap-0.5',
                                        'hover:bg-accent',
                                        'items-start',
                                        'px-2',
                                        'py-1.5',
                                        'rounded-sm',
                                        'text-left',
                                        'text-sm',
                                        'w-full',
                                    )}
                                    data-slot="workspace-user-picker-item"
                                    type="button"
                                    onClick={() => select(m)}
                                >
                                    <span
                                        className={cn(
                                            'flex',
                                            'font-medium',
                                            'gap-1.5',
                                            'items-center',
                                            'w-full',
                                        )}
                                        title={nameOf(m)}
                                    >
                                        {m.bot && (
                                            <MemberPicture
                                                bot={m.bot}
                                                colorKey={m.user_id}
                                                name={nameOf(m)}
                                                size="sm"
                                                title=""
                                            />
                                        )}
                                        <span className={cn('truncate')}>
                                            <MemberNames
                                                member={m}
                                                query={trimmed}
                                            />
                                        </span>
                                        {m.bot && <BotBadge />}
                                    </span>
                                    {/* Long emails stay on one line, cut with an ellipsis */}
                                    <span
                                        className={cn(
                                            'text-muted-foreground',
                                            'text-xs',
                                            'truncate',
                                            'w-full',
                                        )}
                                        data-slot="workspace-user-picker-email"
                                        title={
                                            m.bot ? `@${m.bot.handle}` : m.email
                                        }
                                    >
                                        <Highlight
                                            query={trimmed}
                                            text={
                                                m.bot
                                                    ? `@${m.bot.handle}`
                                                    : m.email
                                            }
                                            words
                                        />
                                    </span>
                                </button>
                            </li>
                        ))}
                    </ul>
                )}
            </PopoverContent>
        </Popover>
    );
}

export {
    WorkspaceUserPicker,
    type IWorkspaceUserPickerProps,
    type Member as PickedMember,
};
