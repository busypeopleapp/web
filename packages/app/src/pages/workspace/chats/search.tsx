import * as React from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate, useSearchParams } from 'react-router';

import { useCompactPage } from '@busypeople/app/layouts/use-compact-page';
import { ChatsGate } from '@busypeople/app/pages/workspace/chats/gate';
import {
    searchSchema,
    type SearchValues,
    toSearchValues,
} from '@busypeople/app/pages/workspace/chats/schema';
import { useChatNames } from '@busypeople/app/pages/workspace/chats/use-chat-names';
import { highlightTerms } from '@busypeople/lib/chats/highlight';
import { decodeMentions, mentionedIds } from '@busypeople/lib/chats/messages';
import { describeError } from '@busypeople/lib/error/describe';
import { DateTime } from '@busypeople/lib/time/types';
import type { ChatsSearchResultOutput as Message } from '@busypeople/server/client/api';
import { Alert, AlertDescription } from '@busypeople/ui/components/alert';
import { Button } from '@busypeople/ui/components/button';
import { EmojiText } from '@busypeople/ui/components/emoji';
import {
    Form,
    FormInput,
    FormSelect,
    FormSubmit,
} from '@busypeople/ui/components/form';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import { User } from '@busypeople/ui/components/user';
import { ViaAppBadge } from '@busypeople/ui/components/via-app-badge';
import useAPI from '@busypeople/ui/hooks/api/use';
import useChats from '@busypeople/ui/hooks/chats/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import {
    useMemberName,
    useMembers,
} from '@busypeople/ui/hooks/members/use-member';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

import { zodResolver } from '@hookform/resolvers/zod';
import { Home, MessageCircle, Search } from 'lucide-react';

/** Results per page. */
const PAGE_SIZE = 20;

/** A found message: its chat, author, time and text, the words marked. */
function Result({
    chatName,
    message,
    onOpen,
    query,
}: {
    chatName: string;
    message: Message;
    onOpen: () => void;
    query: string;
}) {
    const { __, locale } = useI18N();
    const memberName = useMemberName();
    const { workspaces: api } = useAPI();
    const { workspace } = useWorkspace();
    const body = message.body ?? '';
    const members = useMembers(api, workspace?.id, mentionedIds(body));
    // Mentions as names, as in the chat.
    const { text } = decodeMentions(body, (id) => memberName(members[id]));
    const when = DateTime.fromISO(message.created_at)
        .setLocale(locale?.luxonCode ?? 'en-US')
        .toLocaleString(DateTime.DATETIME_MED);

    return (
        <li>
            <button
                className={cn(
                    'border',
                    'cursor-pointer',
                    'flex',
                    'flex-col',
                    'gap-1',
                    'hover:bg-muted/40',
                    'p-3',
                    'rounded-md',
                    'text-left',
                    'w-full',
                )}
                data-slot="chat-search-result"
                type="button"
                onClick={onOpen}
            >
                <span
                    className={cn(
                        'flex',
                        'flex-wrap',
                        'gap-x-2',
                        'items-baseline',
                        'text-xs',
                    )}
                >
                    <span className={cn('font-medium')}>{chatName}</span>
                    <User
                        api={api}
                        className={cn('text-muted-foreground')}
                        id={message.author}
                        workspaceId={workspace?.id ?? ''}
                    />
                    <ViaAppBadge
                        className={cn('self-center')}
                        focusable={false}
                        via={message.via_app}
                    />
                    <time
                        className={cn('text-muted-foreground')}
                        dateTime={message.created_at}
                    >
                        {when}
                    </time>
                    {message.thread_root && (
                        <span className={cn('text-muted-foreground')}>
                            {__('In a thread')}
                        </span>
                    )}
                </span>
                <span
                    className={cn(
                        'line-clamp-3',
                        'text-sm',
                        'whitespace-pre-wrap',
                    )}
                >
                    {highlightTerms(text, query).map((part, i) =>
                        part.match ? (
                            <mark
                                className={cn(
                                    'bg-amber-500/30',
                                    'rounded-sm',
                                    'text-inherit',
                                )}
                                key={i}
                            >
                                {part.text}
                            </mark>
                        ) : (
                            // A highlighted word stays text, even in a
                            // shortcode.
                            <EmojiText key={i} text={part.text} />
                        ),
                    )}
                </span>
            </button>
        </li>
    );
}

/**
 * Searches the messages of the user's chats (never private ones): words
 * that start words of the messages, case and accents aside, in a chat or
 * all, latest or most relevant first. The search lives in the URL; a
 * result opens in its chat (in its thread for a reply).
 */
const ChatSearchPage = () => {
    const { __, __p } = useI18N();
    const { chats: api } = useAPI();
    const { chats } = useChats();
    const { workspace } = useWorkspace();
    const { getLogger } = useLogger();
    const navigate = useNavigate();
    const [params, setParams] = useSearchParams();
    const values = toSearchValues(params);
    const all = React.useMemo(
        () => [...chats.values()].filter((c) => c.visibility !== 'private'),
        [chats],
    );
    const name = useChatNames(all);
    const [results, setResults] = React.useState<Message[] | null>(null);
    const [more, setMore] = React.useState(false);
    const [loading, setLoading] = React.useState(false);
    const [error, setError] = React.useState(false);

    useCompactPage({
        breadcrumb: [
            { href: '/', icon: Home, label: __('Home') },
            {
                href: '/chats',
                icon: MessageCircle,
                label: __p('navigation', 'Chats'),
            },
            { label: __('Search messages') },
        ],
        description: __(
            'Each word matches the start of a word, regardless of case and accents. Searched: every public channel, joined or not, the closed channels you joined, and your topics. Not searched: other closed channels, and direct messages, groups and private channels, which are end-to-end encrypted.',
        ),
        title: __('Search messages'),
    });

    const schema = React.useMemo(
        () =>
            searchSchema({ tooManyWords: __('Search with 10 words at most.') }),
        [__],
    );
    const form = useForm<SearchValues>({
        defaultValues: values,
        resolver: zodResolver(schema),
    });

    const workspaceId = workspace?.id;
    const { chat, q, sort } = values;

    // A page of results for the search in the URL.
    const load = React.useCallback(
        (offset: number) => {
            if (!workspaceId || !q.trim()) return Promise.resolve();
            setLoading(true);
            setError(false);
            return api
                .chatsSearchGet(
                    workspaceId,
                    q,
                    chat === 'all' ? undefined : chat,
                    undefined,
                    undefined,
                    undefined,
                    sort,
                    offset,
                    PAGE_SIZE,
                )
                .then((res) => {
                    const page = res.data.list;
                    setResults((list) =>
                        offset === 0 ? page : [...(list ?? []), ...page],
                    );
                    setMore(res.data.more);
                })
                .catch((err: unknown) => {
                    getLogger(
                        '@busypeople/app/pages/workspace/chats:search',
                    ).debug('failed to search messages', describeError(err));
                    setError(true);
                })
                .finally(() => setLoading(false));
        },
        [api, chat, getLogger, q, sort, workspaceId],
    );

    React.useEffect(() => {
        setResults(null);
        void load(0);
    }, [load]);

    const onSubmit = (next: SearchValues) => {
        setParams({
            ...(next.chat !== 'all' ? { chat: next.chat } : {}),
            q: next.q,
            sort: next.sort,
        });
    };

    const open = (message: Message) => {
        const root = message.thread_root;
        navigate(
            root
                ? `/chats/${message.chat}?message=${root}&thread=${root}`
                : `/chats/${message.chat}?message=${message.id}`,
        );
    };

    return (
        <div className={cn('flex', 'flex-col', 'gap-4', 'max-w-3xl')}>
            <Form
                className={cn('flex', 'flex-col', 'gap-3')}
                form={form}
                onSubmit={onSubmit}
            >
                {/* The words, the whole width, then where and in which order. */}
                <div className={cn('flex', 'gap-2', 'items-end')}>
                    <FormInput
                        className={cn('flex-1', 'min-w-0')}
                        control={form.control}
                        label={__('Words')}
                        name="q"
                        placeholder={__('Words the messages contain…')}
                        required
                    />
                    <FormSubmit>
                        <Search />
                        {__('Search')}
                    </FormSubmit>
                </div>
                <div className={cn('gap-3', 'grid', 'sm:grid-cols-2')}>
                    <FormSelect
                        control={form.control}
                        label={__('In')}
                        name="chat"
                        options={[
                            { label: __('All searchable chats'), value: 'all' },
                            ...all.map((c) => ({
                                label: name(c),
                                value: c.id,
                            })),
                        ]}
                    />
                    <FormSelect
                        control={form.control}
                        label={__('Order')}
                        name="sort"
                        options={[
                            { label: __('Latest first'), value: 'recent' },
                            {
                                label: __('Most relevant first'),
                                value: 'relevant',
                            },
                        ]}
                    />
                </div>
            </Form>
            {error && (
                <Alert variant="destructive">
                    <AlertDescription>
                        {__('The search failed.')}
                    </AlertDescription>
                </Alert>
            )}
            {q && results === null && loading && (
                <Skeleton className={cn('h-24', 'w-full')} />
            )}
            {results?.length === 0 && (
                <p className={cn('text-muted-foreground', 'text-sm')}>
                    {__('No message found.')}
                </p>
            )}
            {results && results.length > 0 && (
                <ul className={cn('flex', 'flex-col', 'gap-2')}>
                    {results.map((m) => (
                        <Result
                            // A chat not joined (a public channel): the
                            // name the search gives.
                            chatName={
                                chats.get(m.chat)
                                    ? name(chats.get(m.chat)!)
                                    : m.chat_name || __('Untitled chat')
                            }
                            key={m.id}
                            message={m}
                            query={q}
                            onOpen={() => open(m)}
                        />
                    ))}
                </ul>
            )}
            {more && (
                <Button
                    className={cn('self-center')}
                    disabled={loading}
                    variant="outline"
                    onClick={() => void load(results?.length ?? 0)}
                >
                    {__('Load more')}
                </Button>
            )}
        </div>
    );
};

/** The page, unless chats are off in this workspace. */
const GatedChatSearchPage = () => (
    <ChatsGate>
        <ChatSearchPage />
    </ChatsGate>
);

export default GatedChatSearchPage;
