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

import { Check, ExternalLink, LoaderCircle } from 'lucide-react';

/** The longest a browser's timer waits; past it, it fires at once. */
const TIMER_MAX_MS = 2 ** 31 - 1;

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

    // The buttons being used, and the ones that work once just used: until
    // the message says by whom. The ref: a double click comes before the
    // next render.
    const busy = React.useRef(new Set<string>());
    const [pending, setPending] = React.useState<ReadonlySet<string>>(
        () => new Set(),
    );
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

    const run = async (key: string, work: () => Promise<void>) => {
        if (busy.current.has(key)) return;
        busy.current.add(key);
        setPending(new Set(busy.current));
        setError(null);
        try {
            await work();
        } finally {
            busy.current.delete(key);
            setPending(new Set(busy.current));
        }
    };

    const tellBot = (key: string, once: boolean) =>
        run(`callback:${key}`, async () => {
            setStatus(__('Sending…'));
            try {
                await api.chatsIdMessagesMessageIdActionsPost(
                    workspaceId,
                    chatId,
                    messageId,
                    { key },
                );
                if (once) setDone((d) => new Set(d).add(key));
                setStatus(__p('chat-action', 'Sent to the bot.'));
            } catch (err) {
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
                                '%s doesn’t answer right now. Try again later.',
                                nameOf(member),
                            )
                          : (refusalText(err) ??
                            __('The bot could not be reached. Try again.')),
                );
            }
        });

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

        if (past) {
            return (
                <Button {...look} disabled key={index} type="button">
                    {label}
                </Button>
            );
        }

        // Said as disabled but still in the keyboard's way: the focus stays
        // on it when it is used, expires, or the bot disables it.
        const used = !action.disabled && !!action.used;
        const off = (icon: React.ReactNode = null, waiting = false) => (
            <Button
                {...look}
                aria-busy={waiting || undefined}
                aria-describedby={used ? `${id}-used-${index}` : undefined}
                aria-disabled
                className={cn(look.className, 'cursor-default', 'opacity-50')}
                key={index}
                type="button"
            >
                {icon}
                {label}
            </Button>
        );
        const waiting = (
            <LoaderCircle
                aria-hidden
                className={cn('animate-spin', 'motion-reduce:animate-none')}
            />
        );

        if (action.disabled) return off();
        if (used) return off(<Check aria-hidden />);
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
            if (pending.has(`callback:${key}`)) return off(waiting, true);
            if (action.once && done.has(key)) return off(<Check aria-hidden />);
            if (!canAct) return off();
            return (
                <Button
                    {...look}
                    key={index}
                    type="button"
                    onClick={() => void tellBot(key, action.once)}
                >
                    {label}
                </Button>
            );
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
                    {label}
                </Button>
            );
        }

        if (target.type === 'settings') {
            if (pending.has('settings')) return off(waiting, true);
            return (
                <Button
                    {...look}
                    key={index}
                    type="button"
                    onClick={() =>
                        void run('settings', () => onSettings!(integration))
                    }
                >
                    <ExternalLink aria-hidden />
                    {label}
                </Button>
            );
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
                                <ExternalLink aria-hidden />
                                {label}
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
                    <Link href={href}>{label}</Link>
                ) : (
                    <a href={href}>{label}</a>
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
