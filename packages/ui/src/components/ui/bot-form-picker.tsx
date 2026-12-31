import * as React from 'react';

import type { IFormInput } from '@busypeople/lib/chats/forms/read';
import { describeError } from '@busypeople/lib/error/describe';
import { labelText } from '@busypeople/lib/labels/display';
import type { ILabelCategoryValues } from '@busypeople/lib/labels/types';
import { memberSearchText } from '@busypeople/lib/members/search';
import { matchWords } from '@busypeople/lib/strings/match';
import {
    DocumentsSearchResultOutputProfileEnum,
    type WorkspacesWorkspaceMemberOutput,
} from '@busypeople/server/client/api';
import {
    ChoicePicker,
    type IChoice,
    type IChoicePickerProps,
} from '@busypeople/ui/components/choice-picker';
import { LabelChip } from '@busypeople/ui/components/label-chip';
import { MemberPicture } from '@busypeople/ui/components/member-picture';
import useAPI from '@busypeople/ui/hooks/api/use';
import useChats from '@busypeople/ui/hooks/chats/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import {
    useMemberDisplayName,
    useMembers,
} from '@busypeople/ui/hooks/members/use-member';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

import { FileText, FolderKanban, Hash } from 'lucide-react';

const LOGGER = '@busypeople/ui/components/ui/bot-form-picker';

/** How long to wait for the next key before searching. */
const SEARCH_DELAY_MS = 250;
/** The most items shown for a search. */
const SHOWN = 20;
const RANGE = `items=0-${SHOWN - 1}`;

/** What every picker takes: the rest is its own. */
type PickerProps = Pick<
    IChoicePickerProps,
    | 'aria-describedby'
    | 'aria-invalid'
    | 'disabled'
    | 'id'
    | 'multiple'
    | 'onChange'
    | 'placeholder'
    | 'required'
    | 'value'
>;

const ICON = cn('shrink-0', 'size-4', 'text-muted-foreground');

/**
 * What a search finds, shortly after the last key. `find` gives null when
 * there is nothing to search for yet.
 */
function useFound(
    query: string,
    find: (query: string) => null | Promise<IChoice[]>,
): { found: IChoice[]; loading: boolean } {
    const { getLogger } = useLogger();
    const [state, setState] = React.useState<{
        found: IChoice[];
        query: null | string;
    }>({ found: [], query: null });
    const latest = React.useRef(find);
    React.useEffect(() => {
        latest.current = find;
    });
    React.useEffect(() => {
        let cancelled = false;
        const timer = setTimeout(
            () => {
                const search = latest.current(query) ?? Promise.resolve([]);
                search
                    .catch((err: unknown) => {
                        getLogger(LOGGER).debug(
                            'items not searched',
                            describeError(err),
                        );
                        return [];
                    })
                    .then((found) => {
                        if (!cancelled) setState({ found, query });
                    });
            },
            query ? SEARCH_DELAY_MS : 0,
        );
        return () => {
            cancelled = true;
            clearTimeout(timer);
        };
    }, [getLogger, query]);
    return { found: state.found, loading: state.query !== query };
}

/**
 * Names the items chosen: those just found, else each one asked for. Null
 * for one the user can't see.
 */
function useChosen(
    ids: string[],
    found: IChoice[],
    read: (id: string) => Promise<IChoice>,
): (id: string) => IChoice | null | undefined {
    const { getLogger } = useLogger();
    const [known, setKnown] = React.useState<
        ReadonlyMap<string, IChoice | null>
    >(() => new Map());
    const asked = React.useRef(new Set<string>());
    const latest = React.useRef({ found, read });
    React.useEffect(() => {
        latest.current = { found, read };
    });
    const key = ids.join(',');
    React.useEffect(() => {
        const learn = (id: string, choice: IChoice | null) =>
            setKnown((k) => new Map(k).set(id, choice));
        for (const id of key ? key.split(',') : []) {
            if (asked.current.has(id)) continue;
            asked.current.add(id);
            const choice = latest.current.found.find((one) => one.id === id);
            if (choice) {
                learn(id, choice);
                continue;
            }
            latest.current
                .read(id)
                .then((one) => learn(id, one))
                .catch((err: unknown) => {
                    getLogger(LOGGER).debug('item not read', {
                        item: id,
                        ...describeError(err),
                    });
                    learn(id, null);
                });
        }
    }, [getLogger, key]);
    return (id) => known.get(id);
}

function ProjectChoice(props: PickerProps) {
    const { __ } = useI18N();
    const { projects: api } = useAPI();
    const { workspace } = useWorkspace();
    const workspaceId = workspace?.id ?? '';
    const [query, setQuery] = React.useState('');
    const choiceOf = (project: { id: string; name: string }): IChoice => ({
        icon: <FolderKanban aria-hidden className={ICON} />,
        id: project.id,
        label: project.name,
    });
    const { found, loading } = useFound(query, async (text) => {
        const { data } = await api.projectsGet(
            workspaceId,
            RANGE,
            text.trim() || undefined,
        );
        return data.list.map(choiceOf);
    });
    const lookup = useChosen(props.value, found, async (id) =>
        choiceOf((await api.projectsIdGet(workspaceId, id)).data),
    );
    return (
        <ChoicePicker
            {...props}
            choices={found}
            empty={__('No project found.')}
            loading={loading}
            lookup={lookup}
            query={query}
            onQueryChange={setQuery}
        />
    );
}

function PageChoice(props: PickerProps) {
    const { __ } = useI18N();
    const { documents: api } = useAPI();
    const { workspace } = useWorkspace();
    const workspaceId = workspace?.id ?? '';
    const [query, setQuery] = React.useState('');
    const choiceOf = (page: { id: string; name?: string }): IChoice => ({
        icon: <FileText aria-hidden className={ICON} />,
        id: page.id,
        label: page.name || __('Untitled'),
    });
    const { found, loading } = useFound(query, (text) =>
        text.trim()
            ? api
                  .documentsSearchGet(workspaceId, text.trim(), RANGE)
                  .then(({ data }) =>
                      data.list
                          .filter(
                              (page) =>
                                  page.profile ===
                                  DocumentsSearchResultOutputProfileEnum.Page,
                          )
                          .map(choiceOf),
                  )
            : null,
    );
    const lookup = useChosen(props.value, found, async (id) =>
        choiceOf((await api.documentsDocumentIdGet(workspaceId, id)).data),
    );
    return (
        <ChoicePicker
            {...props}
            choices={found}
            empty={
                query.trim()
                    ? __('No page found.')
                    : __('Type a few words of the page.')
            }
            loading={loading}
            lookup={lookup}
            query={query}
            onQueryChange={setQuery}
        />
    );
}

function MemberChoice(props: PickerProps) {
    const { __ } = useI18N();
    const { workspaces: api } = useAPI();
    const { workspace } = useWorkspace();
    const nameOf = useMemberDisplayName();
    const workspaceId = workspace?.id ?? '';
    const [query, setQuery] = React.useState('');
    const choiceOf = (member: WorkspacesWorkspaceMemberOutput): IChoice => ({
        description: member.bot ? `@${member.bot.handle}` : member.email,
        icon: (
            <MemberPicture
                bot={member.bot}
                colorKey={member.user_id}
                name={nameOf(member)}
                picture={member.picture}
                size="sm"
                title=""
            />
        ),
        id: member.user_id,
        label: nameOf(member),
    });
    const { found, loading } = useFound(query, (text) => {
        const words = memberSearchText(text);
        return words
            ? api
                  .workspacesMembersGet(workspaceId, RANGE, words)
                  .then(({ data }) => data.list.map(choiceOf))
            : null;
    });
    // The members' own cache, kept up to date: null for a former member.
    const members = useMembers(api, workspaceId, props.value);
    return (
        <ChoicePicker
            {...props}
            choices={found}
            empty={
                memberSearchText(query)
                    ? __('No member found.')
                    : __('Type at least 3 characters.')
            }
            loading={loading}
            lookup={(id) =>
                members[id]
                    ? choiceOf(members[id])
                    : (found.find((one) => one.id === id) ??
                      (members[id] === null ? null : undefined))
            }
            query={query}
            onQueryChange={setQuery}
        />
    );
}

function ChatChoice(props: PickerProps) {
    const { __, __n } = useI18N();
    const { chats: api } = useAPI();
    const { chats } = useChats();
    const { workspace } = useWorkspace();
    const workspaceId = workspace?.id ?? '';
    const [query, setQuery] = React.useState('');
    const choiceOf = (chat: {
        id: string;
        members_count?: number;
        name?: string;
    }): IChoice => ({
        icon: <Hash aria-hidden className={ICON} />,
        id: chat.id,
        label:
            chat.name ||
            (chat.members_count
                ? __n(
                      'Group of %d person',
                      'Group of %d people',
                      chat.members_count,
                      chat.members_count,
                  )
                : __('Untitled chat')),
    });
    // The user's chats, then the public channels they aren't in. Never an
    // end-to-end encrypted one: no bot can be there.
    const own = [...chats.values()]
        .filter(
            (chat) =>
                chat.visibility !== 'private' &&
                chat.kind !== 'direct' &&
                chat.state !== 'archived',
        )
        .map(choiceOf);
    const { found, loading } = useFound(query, async (text) => {
        const { data } = await api.chatsDirectoryGet(
            workspaceId,
            RANGE,
            text.trim() || undefined,
        );
        return data.list.map(choiceOf);
    });
    const mine = new Set(own.map((chat) => chat.id));
    const choices = [
        ...own.filter(
            (chat) => !query.trim() || !!matchWords(chat.label, query),
        ),
        ...found.filter((chat) => !mine.has(chat.id)),
    ];
    const lookup = useChosen(props.value, choices, async (id) => {
        const { data } = await api.chatsIdGet(workspaceId, id);
        return choiceOf(data);
    });
    return (
        <ChoicePicker
            {...props}
            choices={choices}
            empty={__('No chat found.')}
            loading={loading}
            lookup={lookup}
            query={query}
            onQueryChange={setQuery}
        />
    );
}

function LabelChoice({ project, ...props }: PickerProps & { project: string }) {
    const { __ } = useI18N();
    const { projects: api } = useAPI();
    const { workspace } = useWorkspace();
    const { getLogger } = useLogger();
    const workspaceId = workspace?.id ?? '';
    const [query, setQuery] = React.useState('');
    const [labels, setLabels] = React.useState<IChoice[] | null>(null);
    React.useEffect(() => {
        let cancelled = false;
        api.projectsIdLabelsGet(workspaceId, project)
            .then(({ data }) =>
                data.list.flatMap((category) =>
                    (
                        (category.values ??
                            []) as ILabelCategoryValues['values']
                    ).map((value): IChoice => {
                        const label = { category, value };
                        return {
                            id: value.id,
                            label: labelText(label),
                            look: <LabelChip fit label={label} />,
                        };
                    }),
                ),
            )
            .catch((err: unknown) => {
                getLogger(LOGGER).debug('labels not read', {
                    project,
                    ...describeError(err),
                });
                return [];
            })
            .then((all) => {
                if (!cancelled) setLabels(all);
            });
        return () => {
            cancelled = true;
        };
    }, [api, getLogger, project, workspaceId]);
    return (
        <ChoicePicker
            {...props}
            choices={(labels ?? []).filter(
                (label) => !query.trim() || !!matchWords(label.label, query),
            )}
            empty={__('No label matches.')}
            loading={!labels}
            lookup={(id) =>
                labels
                    ? (labels.find((label) => label.id === id) ?? null)
                    : undefined
            }
            query={query}
            onQueryChange={setQuery}
        />
    );
}

/**
 * Chooses items of BusyPeople for a bot's form, among those the user sees.
 * The server also checks that the bot sees them.
 */
function BotFormPicker({
    input,
    ...props
}: PickerProps & { input: IFormInput }) {
    switch (input.type) {
        case 'chat':
            return <ChatChoice {...props} />;
        case 'label':
            return <LabelChoice {...props} project={input.project ?? ''} />;
        case 'member':
            return <MemberChoice {...props} />;
        case 'page':
            return <PageChoice {...props} />;
        case 'project':
            return <ProjectChoice {...props} />;
        default:
            return null;
    }
}

export { BotFormPicker };
