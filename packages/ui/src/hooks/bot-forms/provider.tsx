import * as React from 'react';

import type { FormValue, IFormSubmit } from '@busypeople/lib/chats/forms/read';
import { formText } from '@busypeople/lib/chats/forms/read';
import {
    type IFormSession,
    isFormOver,
    nextSession,
    openingSession,
} from '@busypeople/lib/chats/forms/session';
import {
    type BotRefusal,
    botRefusal,
    refusalText,
} from '@busypeople/lib/chats/refusal';
import { describeError } from '@busypeople/lib/error/describe';
import { getServiceError } from '@busypeople/lib/error/service.error';
import type { ChatsFormOutput } from '@busypeople/server/client/api';
import type { IFormSent } from '@busypeople/ui/components/bot-form-step';
import { BotFormWindow } from '@busypeople/ui/components/bot-form-window';
import useAPI from '@busypeople/ui/hooks/api/use';
import BotFormsContext, {
    type IBotFormButton,
    type IBotFormsValue,
} from '@busypeople/ui/hooks/bot-forms/context';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import usePageLocation from '@busypeople/ui/hooks/page-location/use';
import useRealtime from '@busypeople/ui/hooks/realtime/use';
import { useReferences } from '@busypeople/ui/hooks/references/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { pageOfTarget } from '@busypeople/ui/lib/action-page';

import { toast } from 'sonner';

const LOGGER = '@busypeople/ui/hooks/bot-forms/provider';

/** How often a form that waits is read again, without live updates. */
const POLL_MS = 3000;
/** The same with them: only in case one was lost. */
const POLL_LIVE_MS = 15_000;

/** A form opened here, until it is over. */
interface IOpenForm {
    button: IBotFormButton;
    /** It can't be sent any more, says the server: `problem` tells it. */
    closed: boolean;
    /** The submit button pressed last: its text shows while waiting. */
    pressed: IFormSubmit | null;
    /** Why the last request failed, said over the form. */
    problem: null | string;
    /** A submission is on its way. */
    sending: boolean;
    session: IFormSession;
}

const keyOf = (button: IBotFormButton) => `${button.messageId}:${button.key}`;

/** Whether a form is somewhere else than it was. */
const hasMoved = (from: IFormSession, to: IFormSession) =>
    from.state !== to.state ||
    from.step !== to.step ||
    from.submission !== to.submission;

const statusOf = (err: unknown) =>
    (err as { response?: { status?: number } } | null)?.response?.status;

/**
 * The forms that the buttons of bots' messages open: one window over the
 * page, whatever happens to the message below it. Closing it keeps the
 * form as the server has it: what was typed since is kept nowhere, so the
 * window asks first.
 *
 * Inside the realtime, workspace and references providers.
 */
export default function BotFormsProvider({
    children,
}: React.PropsWithChildren) {
    const { __, __p, locale } = useI18N();
    const { chats: chatsAPI, forms: formsAPI } = useAPI();
    const { workspace } = useWorkspace();
    const { getLogger } = useLogger();
    const { onConnected, status, subscribe } = useRealtime();
    const { openPage } = useReferences();
    const page = usePageLocation();
    const workspaceId = workspace?.id ?? '';

    // The ref is what is true now, for what comes back from the server
    // between two renders; the state shows it.
    const forms = React.useRef<ReadonlyMap<string, IOpenForm>>(new Map());
    const [opened, setOpened] = React.useState(forms.current);
    const shown = React.useRef<null | string>(null);
    const [shownKey, setShownKey] = React.useState<null | string>(null);
    /** The step shown, once something is typed that the server doesn't have. */
    const typed = React.useRef<null | string>(null);
    /** How many times a window was shown: each starts from what is submitted. */
    const [visit, setVisit] = React.useState(0);
    /** The requests opening a form, for what must come after them. */
    const openings = React.useRef(new Map<string, Promise<void>>());
    /** The last read of each form: an older one that ends later is dropped. */
    const reads = React.useRef(new Map<string, number>());
    /** Forms told of before their opening was answered. */
    const early = React.useRef(new Set<string>());

    const save = (next: ReadonlyMap<string, IOpenForm>) => {
        forms.current = next;
        setOpened(next);
    };
    const change = (key: string, fields: Partial<IOpenForm>) => {
        const form = forms.current.get(key);
        if (form) save(new Map(forms.current).set(key, { ...form, ...fields }));
    };
    const drop = (key: string) => {
        const next = new Map(forms.current);
        next.delete(key);
        reads.current.delete(key);
        save(next);
    };
    const show = (key: null | string) => {
        shown.current = key;
        typed.current = null;
        setShownKey(key);
        if (key) setVisit((n) => n + 1);
    };

    const stepOf = (key: string) =>
        `${key}:${forms.current.get(key)?.session.step}`;
    const hasTyped = () => {
        const key = shown.current;
        return !!key && typed.current === stepOf(key);
    };

    // The end: said, and what it opens. Only the app that sent the form goes
    // there by itself, and only while its window is open.
    const finish = (key: string, { button, pressed, session }: IOpenForm) => {
        const visible = shown.current === key;
        const { open } = session;
        // An address is opened by the user, from the window: they see where
        // it leads, and browsers block what opens by itself.
        if (visible && open?.type === 'url') return;
        const message = session.message
            ? formText(session.message, locale?.code)
            : null;
        const href = open && pageOfTarget(open, page, '');
        if (visible) show(null);
        drop(key);
        const goes = visible && !!pressed && !!href;
        const go =
            open?.type === 'url'
                ? () => window.open(open.url, '_blank', 'noopener,noreferrer')
                : () => openPage(href!);
        const action =
            open && !goes
                ? { label: __p('link-action', 'Open'), onClick: go }
                : undefined;
        if (message || action) {
            toast.success(message ?? __('%s is done.', button.name), {
                action,
            });
        }
        if (goes) go();
    };

    const settle = (key: string) => {
        const form = forms.current.get(key);
        if (!form || !isFormOver(form.session.state)) return;
        if (form.session.state === 'done') finish(key, form);
        // Not looked at: the button opens another one.
        else if (shown.current !== key) drop(key);
    };

    const take = (key: string, output: ChatsFormOutput) => {
        const form = forms.current.get(key);
        if (!form) return;
        const session = nextSession(form.session, output);
        if (session === form.session) return;
        // Read again where it was: what was said of it still holds.
        change(
            key,
            hasMoved(form.session, session)
                ? { closed: false, problem: null, session }
                : { session },
        );
        settle(key);
    };

    const expire = (key: string) => {
        const form = forms.current.get(key);
        if (!form || isFormOver(form.session.state)) return;
        change(key, { session: { ...form.session, state: 'expired' } });
        settle(key);
    };

    /** Reads a form again; false when it couldn't. */
    const reread = async (key: string): Promise<boolean> => {
        const session = forms.current.get(key)?.session;
        if (!session?.id || isFormOver(session.state)) return true;
        const turn = (reads.current.get(key) ?? 0) + 1;
        reads.current.set(key, turn);
        const isLast = () =>
            reads.current.get(key) === turn &&
            forms.current.get(key)?.session.id === session.id;
        try {
            const { data } = await formsAPI.formsIdGet(workspaceId, session.id);
            if (isLast()) take(key, data);
            return true;
        } catch (err) {
            if (statusOf(err) === 404) {
                if (isLast()) expire(key);
                return true;
            }
            getLogger(LOGGER).debug('form not read again', {
                form: session.id,
                ...describeError(err),
            });
            return false;
        }
    };

    /** Says that the server refuses a form, for good or only for now. */
    const refuse = (key: string, refusal: BotRefusal) => {
        const form = forms.current.get(key);
        if (!form) return;
        const closed = refusal === 'over';
        change(key, {
            closed,
            problem: !closed
                ? __(
                      '%s doesn’t answer right now, or was removed from the channel.',
                      form.button.name,
                  )
                : form.session.form
                  ? __(
                        'This form can no longer be sent. What you typed is still here: you can copy it.',
                    )
                  : __('This button can no longer be used.'),
        });
    };

    /** Tells the server the form opens: once at a time. */
    const start = (key: string): Promise<void> => {
        const under = openings.current.get(key);
        if (under) return under;
        const form = forms.current.get(key);
        if (!form) return Promise.resolve();
        const { chatId, key: name, messageId } = form.button;
        change(key, { closed: false, problem: null });
        const opening = chatsAPI
            .chatsIdMessagesMessageIdFormsPost(workspaceId, chatId, messageId, {
                key: name,
            })
            .then(async ({ data }) => {
                take(key, data);
                if (early.current.has(data.id)) await reread(key);
            })
            .catch((err: unknown) => {
                getLogger(LOGGER).debug('form not opened', {
                    chat: chatId,
                    messageId,
                    ...describeError(err),
                });
                const refusal = botRefusal(err);
                if (refusal) {
                    refuse(key, refusal);
                    return;
                }
                change(key, {
                    problem:
                        refusalText(err) ??
                        __('The form could not be opened. Try again.'),
                });
            })
            .finally(() => {
                openings.current.delete(key);
                if (!openings.current.size) early.current.clear();
            });
        openings.current.set(key, opening);
        return opening;
    };

    const openFresh = (button: IBotFormButton) => {
        const key = keyOf(button);
        drop(key);
        const session = openingSession(button.form);
        save(
            new Map(forms.current).set(key, {
                button,
                closed: false,
                pressed: null,
                problem: null,
                sending: false,
                session,
            }),
        );
        show(key);
        // Nothing to fill in here: the server isn't told.
        if (!session.unsupported) void start(key);
    };

    const open = (button: IBotFormButton) => {
        const key = keyOf(button);
        const form = forms.current.get(key);
        if (!form || isFormOver(form.session.state)) {
            openFresh(button);
            return;
        }
        // The message may be shown elsewhere, or anew, since; and a button
        // that was gone may be back.
        change(key, { button, closed: false, problem: null });
        show(key);
        if (form.session.id) void reread(key);
        else if (!form.session.unsupported) void start(key);
    };

    /**
     * Sends what was filled in. Says whether the server took it, else the
     * rules it says are broken; neither when `problem` says why.
     */
    const submit = async (
        key: string,
        pressed: IFormSubmit,
        values: Record<string, FormValue>,
    ): Promise<IFormSent> => {
        const nothing = { broken: null, taken: false };
        if (forms.current.get(key)?.sending) return nothing;
        change(key, { pressed, problem: null, sending: true });
        try {
            if (!forms.current.get(key)?.session.id) await start(key);
            const session = forms.current.get(key)?.session;
            // Not opened (said over the form), or already further.
            if (!session?.id || session.state !== 'open') return nothing;
            try {
                const { data } = await formsAPI.formsIdSubmissionsPost(
                    workspaceId,
                    session.id,
                    {
                        button: pressed.id,
                        submission: session.submission + 1,
                        values,
                    },
                );
                take(key, data);
                return { broken: null, taken: true };
            } catch (err) {
                getLogger(LOGGER).debug('form not submitted', {
                    form: session.id,
                    ...describeError(err),
                });
                const failure = getServiceError(err);
                const code = statusOf(err);
                if (code === 404) {
                    expire(key);
                    return nothing;
                }
                if (code === 422 && failure?.fields) {
                    return { broken: failure.fields, taken: false };
                }
                const refusal = botRefusal(err);
                if (refusal) {
                    refuse(key, refusal);
                    return nothing;
                }
                // Sent already (another device, or an answer that got
                // lost): the form says where it is.
                if (code === 409) {
                    await reread(key);
                    const now = forms.current.get(key)?.session;
                    if (!now || hasMoved(session, now)) return nothing;
                }
                change(key, {
                    problem:
                        refusalText(err) ??
                        __('The form could not be sent. Try again.'),
                });
                return nothing;
            }
        } finally {
            change(key, { sending: false });
        }
    };

    const cancel = (key: string) => {
        const id = forms.current.get(key)?.session.id;
        const opening = openings.current.get(key);
        const over = isFormOver(
            forms.current.get(key)?.session.state ?? 'canceled',
        );
        const end = (form: string) =>
            formsAPI.formsIdDelete(workspaceId, form).catch((err: unknown) => {
                // Left on the server, which deletes it in an hour.
                getLogger(LOGGER).debug('form not canceled', {
                    form,
                    ...describeError(err),
                });
            });
        if (id && !over) void end(id);
        else if (opening) {
            void opening.then(() => {
                const late = forms.current.get(key);
                // Pressed again meanwhile: it is in use.
                if (!late?.session.id || shown.current === key) return;
                drop(key);
                void end(late.session.id);
            });
        }
        show(null);
        if (id || !opening) drop(key);
    };

    /** Closes the window only: the button opens the form where it was. */
    const close = () => {
        const key = shown.current;
        if (!key) return;
        show(null);
        const session = forms.current.get(key)?.session;
        if (!session || session.unsupported || isFormOver(session.state)) {
            drop(key);
        }
    };

    // What the effects and the context call: the last render's.
    const latest = React.useRef({ expire, hasTyped, open, reread });
    React.useEffect(() => {
        latest.current = { expire, hasTyped, open, reread };
    });

    React.useEffect(
        () =>
            subscribe((frame) => {
                if (
                    frame.type !== 'form.updated' ||
                    frame.workspace !== workspaceId
                ) {
                    return;
                }
                const data = frame.data as
                    undefined | { id?: string; state?: string };
                if (!data?.id) return;
                const key = [...forms.current].find(
                    ([, form]) => form.session.id === data.id,
                )?.[0];
                if (!key) {
                    if (openings.current.size) early.current.add(data.id);
                } else if (data.state === 'expired') latest.current.expire(key);
                else void latest.current.reread(key);
            }),
        [subscribe, workspaceId],
    );

    // Connected again: what changed meanwhile, on another device too.
    React.useEffect(
        () =>
            onConnected(() => {
                for (const key of forms.current.keys()) {
                    void latest.current.reread(key);
                }
            }),
        [onConnected],
    );

    const waits = [...opened.values()].some(
        (form) => form.session.state === 'waiting',
    );
    const every = status === 'open' ? POLL_LIVE_MS : POLL_MS;
    React.useEffect(() => {
        if (!waits) return;
        const timer = setInterval(() => {
            for (const [key, form] of forms.current) {
                if (form.session.state === 'waiting') {
                    void latest.current.reread(key);
                }
            }
        }, every);
        return () => clearInterval(timer);
    }, [every, waits]);

    // Leaving the app loses what was typed and not sent.
    React.useEffect(() => {
        const warn = (e: BeforeUnloadEvent) => {
            if (latest.current.hasTyped()) e.preventDefault();
        };
        window.addEventListener('beforeunload', warn);
        return () => window.removeEventListener('beforeunload', warn);
    }, []);

    const value = React.useMemo<IBotFormsValue>(
        () => ({ open: (button) => latest.current.open(button) }),
        [],
    );
    const form = shownKey ? opened.get(shownKey) : undefined;

    return (
        <BotFormsContext.Provider value={value}>
            {children}
            <BotFormWindow
                form={
                    form && shownKey
                        ? {
                              ...form,
                              id: `${shownKey}:${visit}`,
                          }
                        : null
                }
                hasTyped={hasTyped}
                onCancel={() => shownKey && cancel(shownKey)}
                onClose={close}
                onRestart={() => form && openFresh(form.button)}
                onRetry={() => shownKey && void start(shownKey)}
                onSubmit={(button, values) =>
                    shownKey
                        ? submit(shownKey, button, values)
                        : Promise.resolve({ broken: null, taken: false })
                }
                onTyped={(has) => {
                    if (!form || !shownKey) return;
                    const step = `${shownKey}:${form.session.step}`;
                    if (has) typed.current = step;
                    else if (typed.current === step) typed.current = null;
                }}
            />
        </BotFormsContext.Provider>
    );
}
