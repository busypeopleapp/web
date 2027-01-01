import * as React from 'react';

import {
    actionName,
    type ActionStyle,
    isActionExpired,
    isAdminAction,
    type MessageAction,
    messageActions,
    nextActionExpiry,
} from '@busypeople/lib/chats/actions';
import { botRefusal, refusalText } from '@busypeople/lib/chats/refusal';
import { describeError } from '@busypeople/lib/error/describe';
import { DateTime } from '@busypeople/lib/time/types';
import { BotButtonLabel } from '@busypeople/ui/components/bot-button-label';
import { Button, type IButtonProps } from '@busypeople/ui/components/button';
import {
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger,
} from '@busypeople/ui/components/tooltip';
import useAPI from '@busypeople/ui/hooks/api/use';
import useBotForms from '@busypeople/ui/hooks/bot-forms/use';
import useChats from '@busypeople/ui/hooks/chats/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import {
    useMember,
    useMemberDisplayName,
    useMemberName,
    useMembers,
} from '@busypeople/ui/hooks/members/use-member';
import usePageLocation from '@busypeople/ui/hooks/page-location/use';
import { useReferences } from '@busypeople/ui/hooks/references/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { pageOfTarget } from '@busypeople/ui/lib/action-page';
import { isBot } from '@busypeople/ui/lib/member';
import { cn } from '@busypeople/ui/lib/utils';

import { LoaderCircle } from 'lucide-react';

/** The longest a browser's timer waits; past it, it fires at once. */
const TIMER_MAX_MS = 2 ** 31 - 1;

/** How long a button works before it looks like it: a fast one never does. */
const WAIT_SHOWN_MS = 300;
/** How long a button told to the bot waits for it to change the message. */
const WAIT_BOT_MS = 3000;

const VARIANTS: Record<ActionStyle, IButtonProps['variant']> = {
    danger: 'destructive',
    info: 'info',
    primary: 'default',
};

interface IChatActionsProps {
    /** Who wrote the message: only a bot's shows buttons. */
    author: null | string | undefined;
    /** The user may use the buttons that tell the bot. */
    canAct?: boolean;
    /** The message's chat. */
    chatId: string;
    messageId: string;
    /** A button leads to another page: what covers it may close. */
    onNavigate?: () => void;
    /**
     * Opens an integration's own settings, saying itself why it can't;
     * absent, that button isn't shown.
     */
    onSettings?: (integration: string) => Promise<void>;
    /** An earlier version of the message: its buttons only show. */
    past?: boolean;
    /** The message's payload, as the server sent it. */
    payload: unknown;
}

/** The time, as far as these buttons care: updated as each one expires. */
function useExpiry(actions: MessageAction[]): [number, () => void] {
    const [now, setNow] = React.useState(() => Date.now());
    const refresh = React.useCallback(() => setNow(Date.now()), []);
    React.useEffect(() => {
        const next = nextActionExpiry(actions, now);
        if (next === null) return;
        const delay = Math.min(Math.max(next - Date.now(), 0), TIMER_MAX_MS);
        const timer = setTimeout(refresh, delay);
        return () => clearTimeout(timer);
    }, [actions, now, refresh]);
    return [now, refresh];
}

/** One use of a button, from its click to the end of its wait. */
interface IUse {
    key: string;
    timers: ReturnType<typeof setTimeout>[];
}

/** The buttons being used: each only once at a time, others stay usable. */
function useWaits() {
    // The ref: a double click comes before the next render.
    const uses = React.useRef(new Map<string, IUse>());
    // By button, whether its wait shows yet.
    const [waits, setWaits] = React.useState<ReadonlyMap<string, boolean>>(
        () => new Map(),
    );

    /** Ends a use, unless it is over: the button may be in another one. */
    const end = React.useCallback((use: IUse) => {
        if (uses.current.get(use.key) !== use) return;
        use.timers.forEach(clearTimeout);
        uses.current.delete(use.key);
        setWaits((w) => {
            const left = new Map(w);
            left.delete(use.key);
            return left;
        });
    }, []);

    /** Starts a use; null when the button is already in one. */
    const start = React.useCallback((key: string): IUse | null => {
        if (uses.current.has(key)) return null;
        const show = (shown: boolean) =>
            setWaits((w) => new Map(w).set(key, shown));
        const use = {
            key,
            timers: [setTimeout(() => show(true), WAIT_SHOWN_MS)],
        };
        uses.current.set(key, use);
        show(false);
        return use;
    }, []);

    /** Ends a use later, unless it is over by then, or already. */
    const endIn = React.useCallback(
        (use: IUse, ms: number) => {
            if (uses.current.get(use.key) !== use) return;
            use.timers.push(setTimeout(() => end(use), ms));
        },
        [end],
    );

    /** Ends the uses of the buttons that tell the bot. */
    const endCallbacks = React.useCallback(() => {
        for (const use of [...uses.current.values()]) {
            if (use.key.startsWith('callback:')) end(use);
        }
    }, [end]);

    React.useEffect(() => {
        const all = uses.current;
        return () => {
            all.forEach((use) => use.timers.forEach(clearTimeout));
            all.clear();
        };
    }, []);

    return { end, endCallbacks, endIn, start, waits };
}

/** Who used the callbacks and forms that work once, and when, under the buttons. */
function UsedActions({
    actions,
    idOf,
}: {
    actions: MessageAction[];
    /** The id of a button's line, which describes it. */
    idOf: (index: number) => string;
}) {
    const { __, locale } = useI18N();
    const { workspaces: api } = useAPI();
    const { workspace } = useWorkspace();
    const memberName = useMemberName();
    const members = useMembers(
        api,
        workspace?.id,
        actions.flatMap((a) => (!a.disabled && a.used?.by) || []),
    );
    return actions.map(
        (action, index) =>
            !action.disabled &&
            action.used && (
                <p
                    className={cn(
                        'text-muted-foreground',
                        'text-xs',
                        'wrap-anywhere',
                    )}
                    data-slot="chat-action-used"
                    id={idOf(index)}
                    key={index}
                >
                    {__(
                        '“%1$s” used by %2$s, %3$s',
                        actionName(action, locale?.code),
                        memberName(
                            action.used.by ? members[action.used.by] : null,
                        ),
                        DateTime.fromISO(action.used.at)
                            .setLocale(locale?.luxonCode ?? 'en-US')
                            .toLocaleString(DateTime.DATETIME_MED) ?? '',
                    )}
                </p>
            ),
    );
}

/** The buttons of a bot's message, once known to have some. */
function BotActions({
    actions,
    author,
    canAct = false,
    chatId,
    messageId,
    onNavigate,
    onSettings,
    past = false,
}: Omit<IChatActionsProps, 'author' | 'payload'> & {
    actions: MessageAction[];
    author: string;
}) {
    const { __, __p, locale } = useI18N();
    const { chats: api, workspaces: membersAPI } = useAPI();
    const { workspace } = useWorkspace();
    const { workspaceAdmin } = useChats();
    const { getLogger } = useLogger();
    const { linkComponent: Link } = useReferences();
    const page = usePageLocation();
    const { open: openForm } = useBotForms();
    const nameOf = useMemberDisplayName();
    const id = React.useId();
    const workspaceId = workspace?.id ?? '';
    const { member } = useMember(membersAPI, workspaceId, author);
    const [now, refreshNow] = useExpiry(actions);

    const { end, endCallbacks, endIn, start, waits } = useWaits();
    // The bot changed the buttons: the ones that told it have waited enough,
    // even if the server hasn't answered yet. Before the new ones show.
    React.useLayoutEffect(endCallbacks, [
        /* effect dep */ actions,
        endCallbacks,
    ]);

    // The ones that work once just used: until the message says by whom.
    const [done, setDone] = React.useState<ReadonlySet<string>>(
        () => new Set(),
    );
    const [status, setStatus] = React.useState('');
    const [error, setError] = React.useState<null | string>(null);
    // The bot changed them, or one was used: what was said is over.
    React.useEffect(() => {
        setDone((d) => (d.size ? new Set() : d));
        setError(null);
        setStatus('');
    }, [/* effect dep */ actions]);

    // The button that has the focus may go: the bot gives fewer of them, or
    // a link that expired becomes a button. The keyboard stays there. React
    // hears nothing when a focused element is removed: `focused` is still it.
    const group = React.useRef<HTMLDivElement>(null);
    const focused = React.useRef<Element | null>(null);
    const firstButton = () =>
        group.current?.querySelector<HTMLElement>('button, a') ?? null;
    React.useLayoutEffect(() => {
        if (!focused.current || focused.current.isConnected) return;
        focused.current = null;
        firstButton()?.focus();
    });

    if (!member || !isBot(member)) return null;
    const integration = member.bot.integration;

    const openSettings = async () => {
        const use = start('settings');
        if (!use) return;
        setError(null);
        try {
            await onSettings!(integration);
        } finally {
            end(use);
        }
    };

    const tellBot = async (key: string, once: boolean) => {
        const use = start(`callback:${key}`);
        if (!use) return;
        setError(null);
        setStatus(__('Sending…'));
        try {
            await api.chatsIdMessagesMessageIdActionsPost(
                workspaceId,
                chatId,
                messageId,
                { key },
            );
            setStatus(__p('chat-action', 'Sent to the bot.'));
            if (once) {
                setDone((d) => new Set(d).add(key));
                end(use);
            } else {
                // The bot acts after the answer, and may change nothing.
                endIn(use, WAIT_BOT_MS);
            }
        } catch (err) {
            end(use);
            getLogger('@busypeople/ui/components/ui/chat-actions').debug(
                'failed to use a button',
                { chat: chatId, messageId, ...describeError(err) },
            );
            setStatus('');
            const refusal = botRefusal(err);
            setError(
                refusal === 'over'
                    ? __('This button can no longer be used.')
                    : refusal === 'away'
                      ? __(
                            '%s doesn’t answer right now, or was removed from the channel.',
                            nameOf(member),
                        )
                      : (refusalText(err) ??
                        __('The bot could not be reached. Try again.')),
            );
        }
    };

    const shown = actions.map((action, index) => {
        if (isAdminAction(action) && !workspaceAdmin) return null;
        // An earlier version's shows, wherever it is.
        if (
            !action.disabled &&
            action.target.type === 'settings' &&
            !onSettings &&
            !past
        ) {
            return null;
        }

        const name = actionName(action, locale?.code);
        const expired = !past && isActionExpired(action, now);
        const label = expired ? __p('chat-action', '%s (expired)', name) : name;
        const look = {
            className: cn(
                // Up to 64 characters: on several lines when narrow.
                'h-auto',
                'max-w-full',
                'min-h-8',
                'py-1',
                'shrink',
                'text-left',
                'whitespace-normal',
                'wrap-anywhere',
            ),
            'data-target': action.disabled ? undefined : action.target.type,
            size: 'sm',
            variant: action.style ? VARIANTS[action.style] : 'outline',
        } as const;

        const { icon } = action;
        const content = <BotButtonLabel icon={icon}>{label}</BotButtonLabel>;

        if (past) {
            return (
                <Button {...look} disabled key={index} type="button">
                    {content}
                </Button>
            );
        }

        // Said as disabled but still in the keyboard's way: the focus stays
        // on it when it is used, expires, or the bot disables it.
        const used = !action.disabled && !!action.used;
        const off = (sign?: 'used') => (
            <Button
                {...look}
                aria-describedby={used ? `${id}-used-${index}` : undefined}
                aria-disabled
                className={cn(look.className, 'cursor-default', 'opacity-50')}
                key={index}
                type="button"
            >
                <BotButtonLabel icon={icon} sign={sign}>
                    {label}
                </BotButtonLabel>
            </Button>
        );
        // Can be used, or waits: the same size, the spinner over the label,
        // which keeps its room and is still read.
        const usable = (
            key: string,
            onClick: () => void,
            sign?: 'external',
        ) => {
            const waiting = waits.has(key);
            const hidden = waits.get(key);
            return (
                <Button
                    {...look}
                    aria-busy={waiting || undefined}
                    aria-disabled={waiting || undefined}
                    className={cn(
                        look.className,
                        'relative',
                        hidden && ['cursor-default', 'opacity-50'],
                    )}
                    key={index}
                    type="button"
                    onClick={waiting ? undefined : onClick}
                >
                    <BotButtonLabel hidden={hidden} icon={icon} sign={sign}>
                        {label}
                    </BotButtonLabel>
                    {hidden && (
                        <span
                            className={cn(
                                'absolute',
                                'flex',
                                'inset-0',
                                'items-center',
                                'justify-center',
                            )}
                        >
                            <LoaderCircle
                                aria-hidden
                                className={cn(
                                    'animate-spin',
                                    'motion-reduce:animate-none',
                                )}
                            />
                        </span>
                    )}
                </Button>
            );
        };

        if (action.disabled) return off();
        if (used) return off('used');
        if (expired) return off();
        const { target } = action;

        // It may have expired while the computer slept.
        const follow = (e: React.MouseEvent) => {
            if (isActionExpired(action, Date.now())) {
                e.preventDefault();
                refreshNow();
                return;
            }
            if (target.type !== 'url') onNavigate?.();
        };

        if (target.type === 'callback') {
            const { key } = target;
            const use = `callback:${key}`;
            if (!waits.has(use)) {
                if (action.once && done.has(key)) {
                    return off('used');
                }
                if (!canAct) return off();
            }
            return usable(use, () => void tellBot(key, action.once));
        }

        if (target.type === 'form') {
            if (!canAct) return off();
            return (
                <Button
                    {...look}
                    aria-haspopup="dialog"
                    key={index}
                    type="button"
                    onClick={() => {
                        if (isActionExpired(action, Date.now())) {
                            refreshNow();
                            return;
                        }
                        openForm({
                            bot: { ...member.bot, id: author },
                            chatId,
                            form: target.form,
                            key: target.key,
                            messageId,
                            name: nameOf(member),
                            returnTo: firstButton,
                        });
                    }}
                >
                    {content}
                </Button>
            );
        }

        if (target.type === 'settings') {
            return usable('settings', () => void openSettings(), 'external');
        }

        if (target.type === 'url') {
            return (
                <Tooltip key={index}>
                    <TooltipTrigger asChild>
                        <Button {...look} asChild onClick={follow}>
                            <a
                                href={target.url}
                                rel="noopener noreferrer"
                                target="_blank"
                            >
                                <BotButtonLabel icon={icon} sign="external">
                                    {label}
                                </BotButtonLabel>
                                <span className={cn('sr-only')}>
                                    {__('(opens in a new tab)')}
                                </span>
                            </a>
                        </Button>
                    </TooltipTrigger>
                    <TooltipContent className={cn('max-w-xs')}>
                        <span className={cn('break-all', 'line-clamp-4')}>
                            {target.url}
                        </span>
                    </TooltipContent>
                </Tooltip>
            );
        }

        const href = pageOfTarget(target, page, integration) ?? '/';
        return (
            <Button {...look} asChild key={index} onClick={follow}>
                {Link ? (
                    <Link href={href}>{content}</Link>
                ) : (
                    <a href={href}>{content}</a>
                )}
            </Button>
        );
    });

    // Only buttons for admins, and the reader isn't one.
    if (shown.every((button) => button === null)) return null;

    return (
        <div
            className={cn('flex', 'flex-col', 'gap-1', 'min-w-0', 'py-1')}
            data-slot="chat-actions"
        >
            <TooltipProvider delayDuration={200}>
                <div
                    aria-label={__('Buttons of the message')}
                    className={cn('flex', 'flex-wrap', 'gap-2')}
                    ref={group}
                    role="group"
                    onBlur={() => (focused.current = null)}
                    onFocus={(e) => (focused.current = e.target)}
                >
                    {shown}
                </div>
            </TooltipProvider>
            {!past && (
                <>
                    <UsedActions
                        actions={actions}
                        idOf={(index) => `${id}-used-${index}`}
                    />
                    <span className={cn('sr-only')} role="status">
                        {status}
                    </span>
                    {error && (
                        <p
                            className={cn('text-destructive', 'text-xs')}
                            data-dim-not
                            role="alert"
                        >
                            {error}
                        </p>
                    )}
                </>
            )}
        </div>
    );
}

/**
 * The buttons an integration's bot put under its message: they lead to an
 * item, a page or a site, tell the bot, or open one of its forms. One that
 * expired or was used is disabled, and says so; one the bot disabled only
 * shows its name. Nothing for a message without any, or written by
 * someone else than a bot.
 */
function ChatActions({ author, payload, ...props }: IChatActionsProps) {
    // The same buttons in a new copy of the message (a reaction, a pin…)
    // are the same: what is going on with them goes on.
    const read = JSON.stringify(messageActions(payload));
    const actions = React.useMemo(
        () => JSON.parse(read) as MessageAction[],
        [read],
    );
    if (!author || !actions.length) return null;
    return <BotActions {...props} actions={actions} author={author} />;
}

export { ChatActions, type IChatActionsProps };
