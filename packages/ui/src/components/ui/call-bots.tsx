import * as React from 'react';

import type {
    ConsentAnswer,
    IBotConsent,
} from '@busypeople/lib/chats/bot-consents';
import type { ICallBot } from '@busypeople/lib/chats/call-bots';
import { Alert, AlertDescription } from '@busypeople/ui/components/alert';
import { Avatar } from '@busypeople/ui/components/avatar';
import { BotBadge } from '@busypeople/ui/components/bot-badge';
import { Button } from '@busypeople/ui/components/button';
import type { ICallBotLeft } from '@busypeople/ui/hooks/calls/context';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

import { Ear, ExternalLink, X } from 'lucide-react';

/** Why a bot left is said this long, when there's nothing to do of it. */
const LEFT_MS = 10_000;
/** A longer reason is shortened, with "Read more". */
const REASON_LENGTH = 140;
/** Past that many people heard, the others are counted. */
const HEARD_NAMED = 4;

interface ICallBotsProps {
    /** The bots in the call, or invited to it. */
    bots: ICallBot[];
    /** What those that joined ask the user, and their answers. */
    consents: IBotConsent[];
    /** The one that just left. */
    left: ICallBotLeft | null;
    /** The user, as the call's participants name them. */
    me?: string;
    /** Someone's name, from their id in the call. */
    nameOf: (user: string) => string;
    onAnswer: (bot: string, answer: ConsentAnswer) => void;
    onClearLeft: () => void;
    /** Invites one that didn't join again; absent when they may not. */
    onInviteAgain?: (bot: ICallBot) => void;
    /** Removes one, or its invitation; absent when they may not. */
    onRemove?: (bot: ICallBot) => void;
}

/** A language as HTML names it: `fr_FR`, `fr-FR`. */
const htmlLang = (locale: string) => locale.replace('_', '-');

/** An `https` address and its domain; `null` for anything else. */
function readLink(url: string): null | { domain: string; href: string } {
    try {
        const { host, href, protocol } = new URL(url);
        return protocol === 'https:' ? { domain: host, href } : null;
    } catch {
        return null;
    }
}

/**
 * The integrations' bots in the user's call: that one listens, who invited
 * it and whose audio it gets; what it asks the user, and their answer,
 * which they can change at any time. Never who refused. Nothing in a call
 * without a bot.
 */
function CallBots({
    bots,
    consents,
    left,
    me,
    nameOf,
    onAnswer,
    onClearLeft,
    onInviteAgain,
    onRemove,
}: ICallBotsProps) {
    const { __ } = useI18N();
    const again =
        left?.reason === 'expired' && onInviteAgain && !bots.length
            ? onInviteAgain
            : undefined;
    const passing = !!left && !again;
    React.useEffect(() => {
        if (!passing) return;
        const timer = setTimeout(onClearLeft, LEFT_MS);
        return () => clearTimeout(timer);
    }, [onClearLeft, passing]);

    const leftText = (() => {
        if (!left) return null;
        const { name } = left.bot;
        switch (left.reason) {
            case 'expired':
                return __('%s did not join the call.', name);
            case 'integration_off':
                return __(
                    '%s left the call: its integration was turned off or removed.',
                    name,
                );
            case 'left':
                // It never joined: it refused. Why is for who invited it.
                return left.bot.state === 'invited'
                    ? __('%s did not join the call.', name)
                    : __('%s left the call.', name);
            default:
                return __('%s was removed from the call.', name);
        }
    })();
    const asking = bots.find((b) =>
        consents.some((c) => c.bot === b.id && c.answer === null),
    );
    // Said once each time it changes, without moving the focus.
    const said =
        leftText ??
        (asking
            ? __(
                  '%s joined the call and asks for your audio. It gets nothing until you accept.',
                  asking.name,
              )
            : bots.length
              ? bots
                    .map((b) =>
                        b.state === 'invited'
                            ? __('%s was invited to the call.', b.name)
                            : b.state === 'disconnected'
                              ? __('%s lost its connection.', b.name)
                              : __('%s is listening.', b.name),
                    )
                    .join(' ')
              : '');

    return (
        <>
            {/* Always there: a region read aloud must exist before its text. */}
            <p aria-live="polite" className={cn('sr-only')}>
                {said}
            </p>
            {left && (
                <div
                    className={cn(
                        'border',
                        'flex',
                        'flex-wrap',
                        'gap-2',
                        'items-center',
                        'p-2',
                        'rounded-md',
                        'text-xs',
                    )}
                    data-slot="call-bot-left"
                >
                    <span className={cn('flex-1', 'min-w-0')}>{leftText}</span>
                    {again && (
                        <Button
                            size="sm"
                            type="button"
                            variant="outline"
                            onClick={() => again(left.bot)}
                        >
                            {__('Invite again')}
                        </Button>
                    )}
                    <Button
                        aria-label={__('Dismiss')}
                        size="icon-sm"
                        type="button"
                        variant="ghost"
                        onClick={onClearLeft}
                    >
                        <X />
                    </Button>
                </div>
            )}
            {bots.map((bot) => (
                <CallBot
                    bot={bot}
                    consent={consents.find((c) => c.bot === bot.id)}
                    // Removed then invited again: another one, asked anew.
                    key={bot.id}
                    me={me}
                    nameOf={nameOf}
                    onAnswer={(answer) => onAnswer(bot.id, answer)}
                    onRemove={onRemove && (() => onRemove(bot))}
                />
            ))}
        </>
    );
}

/** One bot: what everyone sees of it, then the user's own answer. */
function CallBot({
    bot,
    consent,
    me,
    nameOf,
    onAnswer,
    onRemove,
}: {
    bot: ICallBot;
    consent?: IBotConsent;
    me?: string;
    nameOf: (user: string) => string;
    onAnswer: (answer: ConsentAnswer) => void;
    onRemove?: () => void;
}) {
    const box = React.useRef<HTMLElement>(null);
    // "Later": the request folded into a line. Changing one's mind: open.
    const [folded, setFolded] = React.useState(false);
    const [changing, setChanging] = React.useState(false);
    const unanswered =
        consent?.answer === null && consent.progress === 'settled';
    const open = !!consent && (unanswered ? !folded : changing);
    // What had the focus goes: kept here, for the keyboard.
    const stay = () => box.current?.focus();
    const answer = (value: ConsentAnswer) => {
        stay();
        setChanging(false);
        onAnswer(value);
    };

    return (
        <section
            aria-label={bot.name}
            className={cn(
                'border',
                'flex',
                'flex-col',
                'gap-2',
                'max-h-[min(50vh,28rem)]',
                'max-w-2xl',
                'outline-none',
                'overflow-y-auto',
                'p-3',
                'rounded-md',
                'shrink-0',
                'text-sm',
            )}
            data-slot="call-bot"
            data-state={bot.state}
            ref={box}
            tabIndex={-1}
        >
            <div className={cn('flex', 'gap-2', 'items-start')}>
                <Avatar
                    aria-hidden
                    colorKey={bot.integration}
                    name={bot.name}
                    size="sm"
                    src={bot.logo_url}
                />
                <div className={cn('flex-1', 'min-w-0')}>
                    <p className={cn('font-medium', 'wrap-anywhere')}>
                        {bot.name} <BotBadge />
                    </p>
                    <BotState
                        bot={bot}
                        consent={consent}
                        me={me}
                        nameOf={nameOf}
                    />
                </div>
                {onRemove && <RemoveCallBot bot={bot} onRemove={onRemove} />}
            </div>
            {consent &&
                (open ? (
                    <ConsentRequest
                        bot={bot}
                        changing={!unanswered}
                        consent={consent}
                        onAnswer={answer}
                        onLater={() => {
                            stay();
                            setFolded(true);
                            setChanging(false);
                        }}
                    />
                ) : (
                    <OwnAnswer
                        bot={bot}
                        consent={consent}
                        onOpen={() => {
                            stay();
                            if (unanswered) setFolded(false);
                            else setChanging(true);
                        }}
                        onStop={() => answer('refused')}
                    />
                ))}
        </section>
    );
}

/** Removes a bot from a call once confirmed, or cancels its invitation. */
function RemoveCallBot({
    bot,
    onRemove,
}: {
    bot: ICallBot;
    onRemove: () => void;
}) {
    const { __ } = useI18N();
    const invited = bot.state === 'invited';
    return (
        <Button
            aria-label={
                invited
                    ? __('Cancel the invitation of %s', bot.name)
                    : __('Remove %s', bot.name)
            }
            confirmOnClick={
                invited
                    ? undefined
                    : {
                          message: __(
                              'It stops getting any audio at once. You can invite it again.',
                          ),
                          title: __('Remove %s from the call?', bot.name),
                      }
            }
            size="sm"
            type="button"
            variant="outline"
            onClick={onRemove}
        >
            {invited ? __('Cancel') : __('Remove')}
        </Button>
    );
}

/** Where a bot is, who invited it, and whose audio it gets. */
function BotState({
    bot,
    consent,
    me,
    nameOf,
}: {
    bot: ICallBot;
    consent?: IBotConsent;
    me?: string;
    nameOf: (user: string) => string;
}) {
    const { __, __n, locale } = useI18N();
    const by = bot.invited_by;
    const invitedBy = by
        ? by.user === me
            ? __('Invited by you.')
            : __('Invited by %s.', by.name || nameOf(by.user))
        : null;
    // One's own refusal shows at once, before the API says it.
    const heard = (consent?.heard ?? []).filter(
        (h) => h.user !== me || consent?.progress !== 'stopped',
    );
    const text = (() => {
        if (bot.state === 'invited') return __('Waiting for it to join…');
        if (bot.state === 'disconnected') {
            return __(
                'It lost its connection and hears nobody. It may come back.',
            );
        }
        if (!consent) return __('It is in the call.');
        if (!heard.length) return __('It is in the call but hears nobody.');
        const named = heard
            .slice(0, heard.length > HEARD_NAMED + 1 ? HEARD_NAMED : undefined)
            .map((h) => (h.user === me ? __('you') : nameOf(h.user)));
        const more = heard.length - named.length;
        if (more) {
            named.push(__n('%d other person', '%d other people', more, more));
        }
        return __(
            'It is listening. It gets the audio of: %s.',
            new Intl.ListFormat(locale.luxonCode).format(named),
        );
    })();
    return (
        <p className={cn('text-muted-foreground', 'text-xs', 'wrap-anywhere')}>
            {bot.state === 'listening' && heard.length > 0 && (
                <Ear
                    aria-hidden
                    className={cn(
                        'inline',
                        'mr-1',
                        'size-3.5',
                        'text-destructive',
                    )}
                />
            )}
            {text} {invitedBy}
        </p>
    );
}

/**
 * What a bot asks the user: their audio, with its reason and its privacy
 * terms. Not a dialog: the call goes on, and only its two buttons answer.
 */
function ConsentRequest({
    bot,
    changing,
    consent,
    onAnswer,
    onLater,
}: {
    bot: ICallBot;
    /** They answered already. */
    changing: boolean;
    consent: IBotConsent;
    onAnswer: (answer: ConsentAnswer) => void;
    onLater: () => void;
}) {
    const { __, __p, locale } = useI18N();
    const title = React.useId();
    const [whole, setWhole] = React.useState(false);
    const { privacy_url: privacy, reason } = consent;
    const long = reason.text.length > REASON_LENGTH;
    const link = readLink(privacy.url);
    const own = htmlLang(locale.code);
    // Said in its own language only when it isn't the reader's.
    const langOf = (code: string) =>
        htmlLang(code) === own ? undefined : htmlLang(code);
    return (
        <div
            aria-labelledby={title}
            className={cn('border-t', 'flex', 'flex-col', 'gap-2', 'pt-2')}
            data-slot="call-bot-request"
            role="group"
        >
            <p className={cn('font-medium', 'wrap-anywhere')} id={title}>
                {__('Do you let %s get your audio?', bot.name)}
            </p>
            <div className={cn('flex', 'flex-col', 'gap-1')}>
                <p className={cn('text-muted-foreground', 'text-xs')}>
                    {__('It says why it joined:')}
                </p>
                <blockquote
                    className={cn(
                        'border-l-2',
                        'pl-2',
                        'whitespace-pre-line',
                        'wrap-anywhere',

                        long && !whole && 'line-clamp-3',
                    )}
                    lang={langOf(reason.locale)}
                >
                    {reason.text}
                </blockquote>
                {long && (
                    <Button
                        aria-expanded={whole}
                        className={cn('h-auto', 'p-0', 'self-start', 'text-xs')}
                        type="button"
                        variant="link"
                        onClick={() => setWhole((w) => !w)}
                    >
                        {whole ? __('Show less') : __('Read more')}
                    </Button>
                )}
            </div>
            {link && (
                <a
                    className={cn(
                        'self-start',
                        'text-xs',
                        'underline',
                        'underline-offset-2',
                        'wrap-anywhere',
                    )}
                    href={link.href}
                    hrefLang={htmlLang(privacy.locale)}
                    rel="noopener noreferrer"
                    target="_blank"
                >
                    {__('Its privacy terms (%s)', link.domain)}
                    <ExternalLink
                        aria-hidden
                        className={cn('inline', 'ml-1', 'size-3')}
                    />
                </a>
            )}
            <p className={cn('text-muted-foreground', 'text-xs')}>
                {__(
                    'If you refuse, you stay in the call as before. It may still hear you through the microphone of someone near you who accepted. Your answer holds for all your devices, in this call only, and you can change it at any time.',
                )}
            </p>
            {/* Accept and refuse weigh the same, and stay in view while the
            rest scrolls. */}
            <div
                className={cn(
                    '-bottom-3',
                    '-mb-3',
                    'bg-background',
                    'flex',
                    'flex-wrap',
                    'gap-2',
                    'pb-3',
                    'pt-1',
                    'sticky',
                )}
            >
                <Button
                    className={cn('flex-1')}
                    size="sm"
                    type="button"
                    variant="outline"
                    onClick={() => onAnswer('accepted')}
                >
                    {__('Accept')}
                </Button>
                <Button
                    className={cn('flex-1')}
                    size="sm"
                    type="button"
                    variant="outline"
                    onClick={() => onAnswer('refused')}
                >
                    {__p('call-bot', 'Refuse')}
                </Button>
                <Button
                    size="sm"
                    type="button"
                    variant="ghost"
                    onClick={onLater}
                >
                    {changing ? __('Cancel') : __p('call-bot', 'Later')}
                </Button>
            </div>
        </div>
    );
}

/** The user's answer as it stands, and how to change it. */
function OwnAnswer({
    bot,
    consent: { answer, progress },
    onOpen,
    onStop,
}: {
    bot: ICallBot;
    consent: IBotConsent;
    /** Opens the request, to answer or to change the answer. */
    onOpen: () => void;
    onStop: () => void;
}) {
    const { __, __p } = useI18N();
    const { name } = bot;
    const text = (() => {
        switch (progress) {
            case 'accept_failed':
                return answer === null
                    ? __(
                          'Your answer could not be recorded: %s does not get your audio. Try again.',
                          name,
                      )
                    : __(
                          'Your new answer could not be recorded: %s does not get your audio. Try again.',
                          name,
                      );
            case 'accepting':
                return __('Recording your answer…');
            case 'stop_failed':
                return null;
            case 'stopping':
                return __p('call-bot', 'Stopping…');
            case 'stopped':
                return __('Confirmed: %s does not get your audio.', name);
            default:
                return answer === 'accepted'
                    ? __('You let %s get your audio.', name)
                    : answer === 'refused'
                      ? __('%s does not get your audio.', name)
                      : __(
                            '%s waits for your answer. It does not get your audio.',
                            name,
                        );
        }
    })();
    return (
        <div
            className={cn('border-t', 'flex', 'flex-col', 'gap-2', 'pt-2')}
            data-progress={progress}
            data-slot="call-bot-answer"
        >
            {progress === 'stop_failed' && (
                <Alert variant="destructive">
                    <AlertDescription className={cn('text-xs')}>
                        {__(
                            'Your audio may still go to %s: the connection to the servers fails. Mute your microphone or leave the call to be sure. We keep trying.',
                            name,
                        )}
                    </AlertDescription>
                </Alert>
            )}
            <div className={cn('flex', 'flex-wrap', 'gap-2', 'items-center')}>
                <p
                    className={cn('flex-1', 'min-w-32', 'text-xs')}
                    role="status"
                >
                    {text}
                </p>
                {answer === 'accepted' || progress === 'accepting' ? (
                    <Button
                        size="sm"
                        type="button"
                        variant="outline"
                        onClick={onStop}
                    >
                        {__('Stop my audio')}
                    </Button>
                ) : (
                    <Button
                        size="sm"
                        type="button"
                        variant={answer === null ? 'default' : 'outline'}
                        onClick={onOpen}
                    >
                        {answer === null
                            ? __('Answer')
                            : __('Change my answer')}
                    </Button>
                )}
            </div>
        </div>
    );
}

export { CallBots, RemoveCallBot };
