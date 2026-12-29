import * as React from 'react';

import debounce from '@busypeople/lib/async/debounce';
import { DRAFT_TTL } from '@busypeople/lib/chats/drafts';
import {
    commandQuery,
    emojiQuery,
    encodeMentions,
    type IMentionPick,
    mentionQuery,
} from '@busypeople/lib/chats/messages';
import { type IEmoji, nativeShortcodes } from '@busypeople/lib/emoji/catalog';
import { describeError } from '@busypeople/lib/error/describe';
import { matchesShownNames, shownNames } from '@busypeople/lib/members/naming';
import { memberSearchText } from '@busypeople/lib/members/search';
import { BotBadge } from '@busypeople/ui/components/bot-badge';
import { Button } from '@busypeople/ui/components/button';
import { ChatUploads } from '@busypeople/ui/components/chat-uploads';
import {
    ChatVoiceRecorder,
    ChatVoiceReview,
    RecorderProblem,
} from '@busypeople/ui/components/chat-voice-recorder';
import { Emoji } from '@busypeople/ui/components/emoji';
import { EmojiPicker } from '@busypeople/ui/components/emoji-picker';
import { MemberPicture } from '@busypeople/ui/components/member-picture';
import {
    Popover,
    PopoverAnchor,
    PopoverContent,
} from '@busypeople/ui/components/popover';
import { ReadOnlyNote } from '@busypeople/ui/components/read-only-note';
import { Textarea } from '@busypeople/ui/components/textarea';
import useAPI from '@busypeople/ui/hooks/api/use';
import type { IUpload } from '@busypeople/ui/hooks/chats/use-uploads';
import useVoiceRecorder, {
    type IVoiceRecording,
} from '@busypeople/ui/hooks/chats/use-voice-recorder';
import useEmoji from '@busypeople/ui/hooks/emoji/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import {
    useMemberErased,
    useMemberDisplayName,
} from '@busypeople/ui/hooks/members/use-member';
import useStorage from '@busypeople/ui/hooks/storage/use';
import useWorkspaceSettings from '@busypeople/ui/hooks/workspace-settings/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import useWorkspaceState from '@busypeople/ui/hooks/workspace/use-state';
import { isMentionable } from '@busypeople/ui/lib/member';
import { cn } from '@busypeople/ui/lib/utils';

import { Mic, SendHorizontal, Smile, X } from 'lucide-react';

const SUGGESTIONS = 5;
const EMOJI_SUGGESTIONS = 8;
const DEBOUNCE_MS = 200;
/** The counter shows past this share of the limit. */
const COUNTER_FROM = 0.9;
/** What's kept of a message being written: its text and mentions. */
interface IDraft {
    picks: IMentionPick[];
    text: string;
}

/** A draft read back, if it has the expected shape. */
function readDraft(value: unknown): IDraft | undefined {
    if (typeof value !== 'object' || value === null) return undefined;
    const { picks, text } = value as Partial<IDraft>;
    if (typeof text !== 'string' || !Array.isArray(picks)) return undefined;
    return {
        picks: picks.filter(
            (p): p is IMentionPick =>
                typeof p?.id === 'string' && typeof p.label === 'string',
        ),
        text,
    };
}

interface ISuggestion {
    /** A bot suggested after `@`: its logo and badge. */
    bot?: { logo_url: null | string };
    /** The emoji suggested after `:`. */
    emoji?: IEmoji;
    /** A second line: their email, what it notifies, the shortcode. */
    hint: string;
    /** A member's id, `channel`, `here`, or the emoji's id. */
    id: string;
    /** What it inserts, a space after. */
    insert: string;
    /** The first line: `@name`, or the emoji's name. */
    label: string;
    /** The person mentioned, sent as `<@id>`. */
    pick?: IMentionPick;
    /** A command done at once: the box is emptied, nothing inserted. */
    run?: () => void;
}

/** A `/` command the box offers while one is typed at its start. */
export interface IChatCommand {
    /** What it does, in a line. */
    description: string;
    /** Its name, without the `/`. */
    name: string;
    /**
     * Done at once when picked (a chat action: call, pinned messages…),
     * the box emptied; without it, the command is put in the box to
     * complete.
     */
    run?: () => void;
    /** How it's written: `/remindme <what> <when>`. */
    usage: string;
}

interface IChatComposerProps {
    /**
     * The files added to the message, when the chat takes files: dropped
     * on the box, pasted, or added from the "+" menu.
     */
    attachments?: {
        /** Uploads are still going: sending waits. */
        busy: boolean;
        onAdd: (files: File[]) => void;
        onRemove: (key: string) => void;
        /** Files ready to send. */
        ready: number;
        uploads: IUpload[];
    };
    /** Focuses the box once shown. */
    autoFocus?: boolean;
    /** The `/` commands offered as one is typed at the start. */
    commands?: IChatCommand[];
    /**
     * Nothing can be written nor sent for now (a bot that isn't answering):
     * the box stays, with its draft.
     */
    disabled?: boolean;
    /**
     * Keeps what's typed (text and mentions) on this device under this key,
     * as it's typed: found again on coming back, dropped once sent or
     * emptied. Unused when `initial` is given.
     */
    draftKey?: string;
    /** Offers `@channel` and `@here` (not in direct chats). */
    everyone?: boolean;
    /** Text to start from (editing a message), with its mentions. */
    initial?: { picks: IMentionPick[]; text: string };
    /** Longest body accepted, in characters. */
    maxLength: number;
    /** Escape (editing: cancels). */
    onCancel?: () => void;
    /** The draft was kept (true) or dropped (false). */
    onDraftChange?: (has: boolean) => void;
    /** Up arrow in the empty box: edit the user's last message. */
    onEditLast?: () => void;
    /** Cancels the quote (its ×). */
    onQuoteCancel?: () => void;
    /**
     * Sends the body (mentions as `<@id>`). The box empties once it
     * returns, or once its promise resolves; it keeps the text if the
     * promise rejects.
     */
    onSubmit: (body: string) => Promise<void> | void;
    /** The user typed something (to tell others). */
    onTyping?: () => void;
    /**
     * Records voice messages (a microphone button): sends a recording;
     * rejects on failure.
     */
    onVoice?: (recording: IVoiceRecording) => Promise<void>;
    placeholder?: string;
    /** The message quoted by this one: shown above the box. */
    quote?: { author: React.ReactNode; text: React.ReactNode };
    /** The send button's accessible name. */
    submitLabel: string;
    /** More buttons next to the emoji one (a poll…). */
    tools?: React.ReactNode;
}

/**
 * The message box, or in a read-only workspace a note saying nothing can
 * be written (no text, files nor voice messages).
 */
function ChatComposer(props: IChatComposerProps) {
    const { readOnly } = useWorkspaceState();
    if (readOnly) return <ReadOnlyNote />;
    return <ChatComposerBox {...props} />;
}

/**
 * The box to write a message: Enter sends, Shift+Enter starts a new line.
 * `@` offers people to mention (and `@channel`, `@here`), shown as names and
 * sent as `<@id>`; `:` and two letters offer emoji, like the emoji button.
 * A `:shortcode:` typed in full is sent as its emoji. A counter shows near
 * the length limit; a quoted message shows above, with a × to drop it.
 * With `attachments`, files dropped or pasted are added, shown as chips;
 * with `onVoice`, a microphone records a voice message, listened to before
 * it's sent (or thrown away, or recorded again).
 */
function ChatComposerBox({
    attachments,
    autoFocus,
    commands,
    disabled,
    draftKey,
    everyone,
    initial,
    maxLength,
    onCancel,
    onDraftChange,
    onEditLast,
    onQuoteCancel,
    onSubmit,
    onTyping,
    onVoice,
    placeholder,
    quote,
    submitLabel,
    tools,
}: IChatComposerProps) {
    const { __ } = useI18N();
    const nameOf = useMemberDisplayName();
    // Names the workspace doesn't use: not shown, not matched.
    const { members: naming } = useWorkspaceSettings();
    const { workspaces: api } = useAPI();
    const { workspace } = useWorkspace();
    const { getLogger } = useLogger();
    const emoji = useEmoji();
    const storage = useStorage();
    const ref = React.useRef<HTMLTextAreaElement>(null);
    // Editing: that text; else the draft left here, if any.
    const draftStore = initial ? undefined : draftKey;
    const [start] = React.useState<IDraft | undefined>(
        () =>
            initial ??
            (draftStore ? readDraft(storage.get(draftStore)) : undefined),
    );
    const [text, setText] = React.useState(start?.text ?? '');
    const [picks, setPicks] = React.useState<IMentionPick[]>(
        start?.picks ?? [],
    );
    const [caret, setCaret] = React.useState(start?.text.length ?? 0);
    // A text to start from: the caret at its end, to go on typing.
    React.useEffect(() => {
        const at = start?.text.length;
        if (!at || !ref.current) return;
        ref.current.setSelectionRange(at, at);
    }, [start]);
    const [members, setMembers] = React.useState<ISuggestion[]>([]);
    // A member's data erased: no longer suggested.
    useMemberErased((_, user) =>
        setMembers((all) =>
            all.some((m) => m.id === user)
                ? all.filter((m) => m.id !== user)
                : all,
        ),
    );
    const [active, setActive] = React.useState(0);
    const [dismissed, setDismissed] = React.useState(false);
    const [sending, setSending] = React.useState(false);
    const debounceName = `chat-composer:${React.useId()}`;

    const command = commands?.length ? commandQuery(text, caret) : null;
    const mention = command ? null : mentionQuery(text, caret);
    const query = mention?.query.toLowerCase();
    const shortcode = command || mention ? null : emojiQuery(text, caret);
    const token = command ?? mention ?? shortcode;
    const workspaceId = workspace?.id;

    // Members matching what's typed after `@`, from 3 characters (the
    // member search's least).
    React.useEffect(() => {
        if (query === undefined || !memberSearchText(query) || !workspaceId) {
            setMembers([]);
            return;
        }
        const controller = new AbortController();
        debounce(
            debounceName,
            () => {
                api.workspacesMembersGet(
                    workspaceId,
                    `items=0-${SUGGESTIONS - 1}`,
                    query,
                    undefined,
                    undefined,
                    undefined,
                    undefined,
                    undefined,
                    undefined,
                    undefined,
                    undefined,
                    undefined,
                    undefined,
                    { signal: controller.signal },
                )
                    .then((res) => {
                        if (controller.signal.aborted) return;
                        setMembers(
                            res.data.list
                                // A bot that wouldn't answer: not offered.
                                .filter(isMentionable)
                                // Not found through a name it hides.
                                .filter(
                                    (m) =>
                                        // A bot's: by its handle.
                                        m.kind === 'bot' ||
                                        naming.nicknames ||
                                        matchesShownNames(m, query, naming),
                                )
                                .map((found) => shownNames(found, naming))
                                .map((m) => ({
                                    bot: m.bot ?? undefined,
                                    // A bot's handle where a person's email is.
                                    hint: m.bot ? `@${m.bot.handle}` : m.email,
                                    id: m.user_id,
                                    insert: `@${nameOf(m)}`,
                                    label: `@${nameOf(m)}`,
                                    pick: {
                                        id: m.user_id,
                                        label: nameOf(m),
                                    },
                                })),
                        );
                    })
                    .catch((err: unknown) => {
                        if (controller.signal.aborted) return;
                        getLogger(
                            '@busypeople/ui/components/ui/chat-composer',
                        ).debug('failed to search members to mention', {
                            ...describeError(err),
                        });
                    });
            },
            DEBOUNCE_MS,
            controller.signal,
        );
        return () => controller.abort();
    }, [api, debounceName, getLogger, nameOf, naming, query, workspaceId]);

    const draftChangeRef = React.useRef(onDraftChange);
    React.useEffect(() => {
        draftChangeRef.current = onDraftChange;
    });
    // The draft, kept as it's typed; dropped once empty (sent…).
    React.useEffect(() => {
        if (!draftStore) return;
        const has = !!text.trim();
        draftChangeRef.current?.(has);
        if (has) {
            storage.set(
                draftStore,
                {
                    picks: picks.filter((p) => text.includes(`@${p.label}`)),
                    text,
                } satisfies IDraft,
                DRAFT_TTL,
            );
        } else {
            storage.delete(draftStore);
        }
    }, [draftStore, picks, storage, text]);

    let suggestions: ISuggestion[] = [];
    if (command && commands) {
        suggestions = commands
            .filter((c) => c.name.startsWith(command.query))
            .map((c) => ({
                hint: c.description,
                id: `/${c.name}`,
                insert: `/${c.name}`,
                label: c.usage,
                run: c.run,
            }));
    } else if (query !== undefined) {
        const everyoneOptions: ISuggestion[] = everyone
            ? [
                  {
                      hint: __('Notifies every member'),
                      id: 'channel',
                      insert: '@channel',
                      label: '@channel',
                  },
                  {
                      hint: __('Notifies the members online'),
                      id: 'here',
                      insert: '@here',
                      label: '@here',
                  },
              ]
            : [];
        suggestions = [
            ...everyoneOptions.filter((s) => s.id.startsWith(query)),
            ...members,
        ];
    } else if (shortcode && emoji) {
        suggestions = emoji.catalog
            .search(shortcode.query, EMOJI_SUGGESTIONS)
            .map((e) => ({
                emoji: e,
                hint: e.shortcodes[0] ? `:${e.shortcodes[0]}:` : '',
                id: e.id,
                insert: e.native ?? `:${e.shortcodes[0]}:`,
                label: e.label,
            }));
    }
    const open = suggestions.length > 0 && !dismissed && !disabled;
    const selected = Math.min(active, suggestions.length - 1);

    const update = (value: string, at: number) => {
        setText(value);
        setCaret(at);
        setDismissed(false);
        setActive(0);
        if (value.trim()) onTyping?.();
    };

    // Where the caret goes once the box shows an insertion: set as soon as
    // the text is in, before any key typed next (a frame later, Safari
    // would put what's typed meanwhile before it).
    const caretAfter = React.useRef<null | number>(null);
    React.useLayoutEffect(() => {
        const at = caretAfter.current;
        if (at === null || !ref.current) return;
        caretAfter.current = null;
        ref.current.focus();
        ref.current.setSelectionRange(at, at);
    }, [/* effect dep */ text]);

    // Inserts at the caret, a space after, and puts the caret after it.
    const insertAt = (start: number, end: number, inserted: string) => {
        const value = `${text.slice(0, start)}${inserted} ${text.slice(end)}`;
        const at = start + inserted.length + 1;
        caretAfter.current = at;
        setText(value);
        setCaret(at);
    };

    const pick = (s: ISuggestion) => {
        if (!token) return;
        if (s.run) {
            setText('');
            setMembers([]);
            s.run();
            return;
        }
        if (s.pick) {
            const picked = s.pick;
            setPicks((list) => [
                ...list.filter((p) => p.id !== picked.id),
                picked,
            ]);
        }
        insertAt(token.start, caret, s.insert);
        setMembers([]);
    };

    // The emoji button: at the caret.
    const pickEmoji = (e: IEmoji) =>
        insertAt(caret, caret, e.native ?? `:${e.shortcodes[0]}:`);

    const recorder = useVoiceRecorder();
    const [voiceError, setVoiceError] = React.useState<null | string>(null);
    // A recording stopped, to listen to before sending.
    const [recorded, setRecorded] = React.useState<IVoiceRecording | null>(
        null,
    );
    const [dragging, setDragging] = React.useState(false);
    const tooLong = text.length > maxLength;
    // Nothing to send: no text, no file ready.
    const empty = text.trim().length === 0 && !attachments?.ready;
    const waiting = !!attachments?.busy;

    const submit = () => {
        if (disabled || empty || tooLong || sending || waiting) return;
        const typed = emoji
            ? nativeShortcodes(text.trim(), emoji.catalog)
            : text.trim();
        const body = encodeMentions(typed, picks);
        let result: Promise<void> | void;
        try {
            result = onSubmit(body);
        } catch {
            return;
        }
        if (!result) {
            setText('');
            setPicks([]);
            setCaret(0);
            return;
        }
        setSending(true);
        result
            .then(() => {
                setText('');
                setPicks([]);
                setCaret(0);
            })
            .catch(() => undefined)
            .finally(() => setSending(false));
    };

    const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
        if (e.nativeEvent.isComposing) return;
        if (open) {
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                e.preventDefault();
                const step = e.key === 'ArrowDown' ? 1 : -1;
                setActive(
                    (selected + step + suggestions.length) % suggestions.length,
                );
                return;
            }
            if (e.key === 'Enter' || e.key === 'Tab') {
                e.preventDefault();
                pick(suggestions[selected]);
                return;
            }
            if (e.key === 'Escape') {
                e.preventDefault();
                setDismissed(true);
                return;
            }
        }
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            submit();
            return;
        }
        if (e.key === 'Escape' && onCancel) {
            e.preventDefault();
            onCancel();
            return;
        }
        if (e.key === 'ArrowUp' && text.length === 0 && onEditLast) {
            e.preventDefault();
            onEditLast();
        }
    };

    return (
        <Popover
            open={open}
            onOpenChange={(next) => {
                if (!next) setDismissed(true);
            }}
        >
            <div
                className={cn(
                    'flex',
                    'flex-col',
                    'gap-1',
                    'rounded-md',

                    dragging && 'outline-2',
                    dragging && 'outline-dashed',
                    dragging && 'outline-primary',
                )}
                data-slot="chat-composer"
                // Files dropped on the box are attached.
                onDragLeave={() => setDragging(false)}
                onDragOver={(e) => {
                    if (
                        !attachments ||
                        !e.dataTransfer.types.includes('Files')
                    ) {
                        return;
                    }
                    // Disabled too: the browser would open the file instead.
                    e.preventDefault();
                    if (disabled) {
                        e.dataTransfer.dropEffect = 'none';
                        return;
                    }
                    setDragging(true);
                }}
                onDrop={(e) => {
                    setDragging(false);
                    if (!attachments || e.dataTransfer.files.length === 0)
                        return;
                    e.preventDefault();
                    if (disabled) return;
                    attachments.onAdd([...e.dataTransfer.files]);
                }}
            >
                {attachments && (
                    <ChatUploads
                        uploads={attachments.uploads}
                        onRemove={attachments.onRemove}
                    />
                )}
                {quote && (
                    <div
                        className={cn(
                            'border-l-2',
                            'border-primary',
                            'flex',
                            'gap-2',
                            'items-start',
                            'pl-2',
                            'text-xs',
                        )}
                        data-slot="chat-composer-quote"
                    >
                        <div className={cn('flex-1', 'min-w-0')}>
                            <span className={cn('font-medium')}>
                                {__('Replying to')} {quote.author}
                            </span>
                            <p
                                className={cn(
                                    'text-muted-foreground',
                                    'truncate',
                                )}
                            >
                                {quote.text}
                            </p>
                        </div>
                        {onQuoteCancel && (
                            <Button
                                aria-label={__('Cancel the quote')}
                                size="icon-xs"
                                title={__('Cancel the quote')}
                                type="button"
                                variant="ghost"
                                onClick={onQuoteCancel}
                            >
                                <X />
                            </Button>
                        )}
                    </div>
                )}
                {voiceError && (
                    <p
                        className={cn('text-destructive', 'text-xs')}
                        role="alert"
                    >
                        {voiceError}
                    </p>
                )}
                <PopoverAnchor asChild>
                    <div className={cn('flex', 'gap-2', 'items-end')}>
                        {recorder.state === 'recording' ? (
                            <ChatVoiceRecorder
                                elapsedMs={recorder.elapsedMs}
                                levels={recorder.levels}
                                onCancel={recorder.cancel}
                                onStop={() =>
                                    void recorder.stop().then(setRecorded)
                                }
                            />
                        ) : recorded ? (
                            <ChatVoiceReview
                                disabled={disabled}
                                recording={recorded}
                                onDiscard={() => setRecorded(null)}
                                onRecordAgain={() => {
                                    setRecorded(null);
                                    void recorder.start();
                                }}
                                onSend={async () => {
                                    if (!onVoice) return;
                                    try {
                                        await onVoice(recorded);
                                        setRecorded(null);
                                        setVoiceError(null);
                                    } catch {
                                        setVoiceError(
                                            __(
                                                'The voice message could not be sent.',
                                            ),
                                        );
                                    }
                                }}
                            />
                        ) : (
                            <fieldset
                                className={cn('contents')}
                                disabled={disabled}
                            >
                                {tools}
                                <EmojiPicker custom onPick={pickEmoji}>
                                    <Button
                                        aria-label={__('Add an emoji')}
                                        size="icon"
                                        title={__('Add an emoji')}
                                        type="button"
                                        variant="ghost"
                                    >
                                        <Smile />
                                    </Button>
                                </EmojiPicker>
                                <Textarea
                                    aria-label={placeholder}
                                    autoFocus={autoFocus}
                                    className={cn(
                                        'max-h-60',
                                        'min-h-10',
                                        'resize-none',
                                    )}
                                    data-slot="chat-composer-input"
                                    placeholder={placeholder}
                                    ref={ref}
                                    rows={1}
                                    value={text}
                                    onChange={(e) =>
                                        update(
                                            e.target.value,
                                            e.target.selectionStart,
                                        )
                                    }
                                    onKeyDown={onKeyDown}
                                    onPaste={(e) => {
                                        // Pasted files (screenshots…) are attached.
                                        const pasted = [
                                            ...e.clipboardData.files,
                                        ];
                                        if (!attachments || pasted.length === 0)
                                            return;
                                        e.preventDefault();
                                        attachments.onAdd(pasted);
                                    }}
                                    onSelect={(e) =>
                                        setCaret(e.currentTarget.selectionStart)
                                    }
                                />
                                {onVoice && empty && (
                                    <Button
                                        aria-label={__(
                                            'Record a voice message',
                                        )}
                                        size="icon"
                                        title={__('Record a voice message')}
                                        type="button"
                                        variant="ghost"
                                        onClick={() => {
                                            setVoiceError(null);
                                            void recorder.start();
                                        }}
                                    >
                                        <Mic />
                                    </Button>
                                )}
                                <Button
                                    aria-label={submitLabel}
                                    disabled={
                                        empty || tooLong || sending || waiting
                                    }
                                    size="icon"
                                    title={
                                        waiting
                                            ? __(
                                                  'Waiting for the files to upload…',
                                              )
                                            : submitLabel
                                    }
                                    type="button"
                                    onClick={submit}
                                >
                                    <SendHorizontal />
                                </Button>
                            </fieldset>
                        )}
                    </div>
                </PopoverAnchor>
                <RecorderProblem state={recorder.state} />
                {text.length >= maxLength * COUNTER_FROM && (
                    <p
                        aria-live="polite"
                        className={cn(
                            'tabular-nums',
                            'text-xs',
                            tooLong
                                ? 'text-destructive'
                                : 'text-muted-foreground',
                        )}
                        data-slot="chat-composer-counter"
                    >
                        {__('%1$d / %2$d characters', text.length, maxLength)}
                    </p>
                )}
            </div>
            <PopoverContent
                align="start"
                className={cn('p-1', command ? 'w-96' : 'w-72')}
                data-slot="chat-composer-suggestions"
                side="top"
                onInteractOutside={(e) => {
                    if (ref.current?.contains(e.target as Node)) {
                        e.preventDefault();
                    }
                }}
                onOpenAutoFocus={(e) => e.preventDefault()}
            >
                <ul
                    aria-label={
                        command
                            ? __('Commands')
                            : mention
                              ? __('People to mention')
                              : __('Emoji')
                    }
                    role="listbox"
                >
                    {suggestions.map((s, index) => (
                        <li
                            aria-selected={index === selected}
                            className={cn(
                                'cursor-pointer',
                                'flex',
                                'flex-col',
                                'px-2',
                                'py-1.5',
                                'rounded-sm',
                                'text-sm',

                                index === selected && 'bg-accent',
                            )}
                            key={s.id}
                            role="option"
                            onMouseDown={(e) => {
                                // Keeps the focus in the box.
                                e.preventDefault();
                                pick(s);
                            }}
                            onMouseEnter={() => setActive(index)}
                        >
                            <span
                                className={cn(
                                    'flex',
                                    'font-medium',
                                    'gap-2',
                                    'items-center',
                                    'truncate',
                                )}
                            >
                                {s.emoji && (
                                    <Emoji
                                        className={cn('text-lg')}
                                        emoji={s.emoji}
                                    />
                                )}
                                {s.bot && (
                                    <MemberPicture
                                        bot={s.bot}
                                        colorKey={s.id}
                                        name={s.label.slice(1)}
                                        size="sm"
                                        title=""
                                    />
                                )}
                                <span className={cn('truncate')}>
                                    {s.label}
                                </span>
                                {s.bot && <BotBadge />}
                            </span>
                            <span
                                className={cn(
                                    'text-muted-foreground',
                                    'text-xs',
                                    // A command's description: whole.
                                    command ? 'line-clamp-2' : 'truncate',
                                )}
                            >
                                {s.hint}
                            </span>
                        </li>
                    ))}
                </ul>
            </PopoverContent>
        </Popover>
    );
}

export { ChatComposer };
