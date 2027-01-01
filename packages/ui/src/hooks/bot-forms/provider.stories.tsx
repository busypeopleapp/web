import * as React from 'react';

import type {
    IRealtimeConnection,
    IRealtimeFrame,
} from '@busypeople/lib/realtime/client';
import type {
    ChatsApi,
    DocumentsApi,
    FormsApi,
    ProjectsApi,
    WorkspacesApi,
} from '@busypeople/server/client/api';
import { ChatActions } from '@busypeople/ui/components/chat-actions';
import { ChatMessage } from '@busypeople/ui/components/chat-message';
import APIContext from '@busypeople/ui/hooks/api/context';
import apiDefault from '@busypeople/ui/hooks/api/default';
import BotFormsProvider from '@busypeople/ui/hooks/bot-forms/provider';
import ChatsContext, { type Chat } from '@busypeople/ui/hooks/chats/context';
import chatsDefault from '@busypeople/ui/hooks/chats/default';
import I18NProvider from '@busypeople/ui/hooks/i18n/provider';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import RealtimeContext, {
    type IRealtimeValue,
} from '@busypeople/ui/hooks/realtime/context';
import realtimeDefault from '@busypeople/ui/hooks/realtime/default';
import ReferencesContext from '@busypeople/ui/hooks/references/context';
import referencesDefault from '@busypeople/ui/hooks/references/default';
import WorkspaceContext, {
    type Workspace,
} from '@busypeople/ui/hooks/workspace/context';
import { DEVICE_ZONE } from '@busypeople/ui/lib/time-zone';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { toast, Toaster } from 'sonner';
import {
    expect,
    fireEvent,
    fn,
    userEvent,
    waitFor,
    within,
} from 'storybook/test';

// A workspace of its own: the member cache is shared between stories.
const WORKSPACE = 'bot-forms-stories';
const BOT = '0190a0e0-0000-7000-8000-0000000000b1';
const ANN = '0190a0e0-0000-7000-8000-0000000000a0';
const ITEM = '0190a0e0-0000-7000-8000-000000000001';
const HIDDEN = '0190a0e0-0000-7000-8000-000000000002';
const PRIVATE = '0190a0e0-0000-7000-8000-000000000003';
/** Members are looked up in batches, once a second. */
const WAIT = { timeout: 4000 };

const text = (en: string) => ({ en_US: en, fr_FR: `${en} (fr)` });
const input = (type: string, id: string, label: string, more: object = {}) => ({
    id,
    label: text(label),
    type,
    ...more,
});
const send = (more: object = {}) => ({
    id: 'send',
    label: text('Send'),
    style: 'primary',
    type: 'submit',
    ...more,
});
/** A form with these items, then these buttons. */
const formOf = (
    title: string,
    items: object[],
    buttons: object[] = [send(), { type: 'cancel' }],
) => ({
    groups: [{ items }, { items: buttons }],
    title: text(title),
    version: 1,
});

const reason = formOf('Refuse the request', [
    input('multiline', 'reason', 'Reason', {
        messages: { required: text('Tell them why') },
        required: true,
    }),
]);

/** The form as the server says it is. */
const stateOf = (fields: object = {}) => ({
    errors: null,
    expires_at: '2999-01-01T00:00:00Z',
    failure: null,
    form: reason,
    id: 'form-1',
    integration: { id: 'integration-1', name: 'Requests' },
    message: null,
    open: null,
    state: 'open',
    submission: 0,
    time_zone: 'Europe/Paris',
    values: null,
    ...fields,
});

type Call = (...args: unknown[]) => Promise<unknown>;
const open = fn<Call>();
const read = fn<Call>();
const submit = fn<Call>();
const cancel = fn<Call>();
const openPage = fn();

const answers = (fields?: object) => Promise.resolve({ data: stateOf(fields) });
const refusal = (status: number, data: object = {}) =>
    Object.assign(new Error('refused'), {
        response: {
            data: { message: 'Refused', type: 'Conflict', ...data },
            status,
        },
    });

let listeners: ((frame: IRealtimeFrame) => void)[] = [];
let connected: ((info: IRealtimeConnection) => void)[] = [];
/** The server says the form changed. */
const told = (state = 'open', submission = 1) =>
    listeners.forEach((listener) =>
        listener({
            data: { id: 'form-1', state, submission },
            type: 'form.updated',
            workspace: WORKSPACE,
        }),
    );

const people = {
    [ANN]: { first_name: 'Ann', kind: 'person', last_name: 'Lee' },
    [BOT]: {
        bot: { handle: 'requests', integration: 'integration-1' },
        first_name: 'Requests',
        kind: 'bot',
    },
} as Record<string, object>;

const list = (...items: object[]) => Promise.resolve({ data: { list: items } });
const labels = [
    {
        color: '#336699',
        id: 'category',
        multiple: true,
        name: 'type',
        priority: 1,
        short: null,
        values: [
            {
                color: '#993366',
                id: ITEM,
                name: 'bug',
                position: 0,
                short: null,
            },
        ],
    },
];

const api = {
    ...apiDefault,
    chats: {
        chatsDirectoryGet: () => list({ id: HIDDEN, name: 'lobby' }),
        chatsIdMessagesMessageIdFormsPost: open,
    } as unknown as ChatsApi,
    documents: {
        documentsSearchGet: () =>
            list({ id: ITEM, name: 'Handbook', profile: 'page' }),
    } as unknown as DocumentsApi,
    forms: {
        formsIdDelete: cancel,
        formsIdGet: read,
        formsIdSubmissionsPost: submit,
    } as unknown as FormsApi,
    projects: {
        projectsGet: () => list({ id: ITEM, name: 'Website' }),
        projectsIdGet: () => Promise.reject(refusal(404)),
        projectsIdLabelsGet: () => list(...labels),
    } as unknown as ProjectsApi,
    workspaces: {
        workspacesMembersBatchGet: (_w: string, ids: string[] = []) =>
            list(...ids.map((id) => ({ user_id: id, ...people[id] }))),
        workspacesMembersGet: () => list({ user_id: ANN, ...people[ANN] }),
    } as unknown as WorkspacesApi,
};

const chat = (id: string, name: string, visibility: string) =>
    [id, { id, kind: 'channel', name, state: 'open', visibility }] as const;
const chats = new Map([
    chat(ITEM, 'general', 'public'),
    chat(PRIVATE, 'secret', 'private'),
]) as unknown as ReadonlyMap<string, Chat>;

const realtime: IRealtimeValue = {
    ...realtimeDefault,
    onConnected: (listener) => {
        connected.push(listener);
        return () => {
            connected = connected.filter((one) => one !== listener);
        };
    },
    status: 'open',
    subscribe: (listener) => {
        listeners.push(listener);
        return () => {
            listeners = listeners.filter((one) => one !== listener);
        };
    },
};

/** The bot edits its message. */
let edit: (actions: object[]) => void = () => undefined;
const filled = { disabled: true, name: text('Form filled, thanks') };

interface IDemoProps {
    /** Buttons before the one of the form. */
    before?: object[];
    /** The form in the button; none: the integration is asked for it. */
    form?: object;
}

/** A message with a button that opens a form. */
function Demo({ before = [], form }: IDemoProps) {
    const [edited, setEdited] = React.useState<null | object[]>(null);
    React.useEffect(() => {
        edit = setEdited;
    }, []);
    return (
        <APIContext.Provider value={api}>
            <WorkspaceContext.Provider
                value={{
                    ready: true,
                    workspace: { id: WORKSPACE } as Workspace,
                }}
            >
                <RealtimeContext.Provider value={realtime}>
                    <ChatsContext.Provider
                        value={{ ...chatsDefault, chats: chats as never }}
                    >
                        <ReferencesContext.Provider
                            value={{ ...referencesDefault, openPage }}
                        >
                            <BotFormsProvider>
                                <ChatActions
                                    author={BOT}
                                    canAct
                                    chatId="c"
                                    messageId="m"
                                    payload={{
                                        actions: edited ?? [
                                            ...before,
                                            {
                                                name: text('Refuse'),
                                                target: {
                                                    form,
                                                    key: 'refuse',
                                                    type: 'form',
                                                },
                                            },
                                        ],
                                    }}
                                />
                            </BotFormsProvider>
                        </ReferencesContext.Provider>
                    </ChatsContext.Provider>
                </RealtimeContext.Provider>
            </WorkspaceContext.Provider>
            <Toaster />
        </APIContext.Provider>
    );
}

const meta: Meta<typeof Demo> = {
    args: { form: reason },
    beforeEach: () => {
        for (const call of [open, read, submit, cancel, openPage]) {
            call.mockReset();
        }
        open.mockImplementation(() => answers());
        read.mockImplementation(() => answers());
        submit.mockImplementation(() =>
            answers({ state: 'waiting', submission: 1 }),
        );
        cancel.mockResolvedValue({});
        // They are kept out of React, and would go on in the next story.
        return () => {
            toast.dismiss();
        };
    },
    component: Demo,
    title: 'Hooks/BotForms',
};

export default meta;
type Story = StoryObj<typeof Demo>;

/** The bot dims its message. */
let dim: (dimmed: boolean) => void = () => undefined;

const nothing = () => Promise.resolve();

/** The whole message, which its bot may dim. */
function DimmedMessage({ form }: IDemoProps) {
    const [dimmed, setDimmed] = React.useState(false);
    React.useEffect(() => {
        dim = setDimmed;
    }, []);
    return (
        <APIContext.Provider value={api}>
            <WorkspaceContext.Provider
                value={{
                    ready: true,
                    workspace: { id: WORKSPACE } as Workspace,
                }}
            >
                <RealtimeContext.Provider value={realtime}>
                    <BotFormsProvider>
                        <ChatMessage
                            can={{
                                act: true,
                                addOption: false,
                                closePoll: false,
                                delete: false,
                                edit: false,
                                history: false,
                                pin: false,
                                quote: false,
                                react: false,
                                thread: false,
                                vote: false,
                            }}
                            editing={false}
                            everyone={false}
                            header
                            maxLength={4000}
                            me={ANN}
                            message={{
                                author: BOT,
                                body: 'A request from Ann',
                                chat: 'c',
                                created_at: '2026-06-01T12:00:00Z',
                                id: 'm',
                                kind: 'text',
                                payload: {
                                    actions: [
                                        {
                                            name: text('Refuse'),
                                            target: {
                                                form,
                                                key: 'refuse',
                                                type: 'form',
                                            },
                                        },
                                    ],
                                    dimmed: dimmed || undefined,
                                },
                                seq: 1,
                                via_app: null,
                            }}
                            onDelete={nothing}
                            onEdit={nothing}
                            onEditingChange={fn()}
                            onHistory={fn()}
                        />
                    </BotFormsProvider>
                </RealtimeContext.Provider>
            </WorkspaceContext.Provider>
        </APIContext.Provider>
    );
}

/** What is on the page, out of the story's own element too. */
const bodyOf = (element: HTMLElement) => within(element.ownerDocument.body);

/** The window, once it is there and nothing is open above it. */
async function windowOf(element: HTMLElement) {
    // By its role, it isn't found while something else hides it.
    const dialog = await bodyOf(element).findByRole('dialog', {
        name: /./,
    });
    // It fades in.
    await waitFor(() => expect(dialog).toBeVisible());
    return within(dialog);
}

/** Presses the message's button: the window. */
async function press(element: HTMLElement) {
    await userEvent.click(
        await bodyOf(element).findByRole('button', { name: 'Refuse' }, WAIT),
    );
    return windowOf(element);
}

const gone = (element: HTMLElement) =>
    waitFor(() =>
        expect(
            element.ownerDocument.querySelector('[role="dialog"]'),
        ).toBeNull(),
    );

/** Drawn before the server answers; checked, sent, and over. */
export const FormInTheButton: Story = {
    play: async ({ canvasElement }) => {
        let answer: (value: unknown) => void = () => undefined;
        open.mockReturnValue(new Promise((resolve) => (answer = resolve)));
        const view = await press(canvasElement);
        await expect(
            view.getByRole('heading', { name: 'Refuse the request' }),
        ).toBeVisible();
        await expect(view.getAllByText('Form of Requests')[0]).toBeVisible();
        const field = view.getByRole('textbox', { name: 'Reason' });
        await waitFor(() => expect(field).toHaveFocus());

        // The integration's words, on the input, which gets the focus.
        await userEvent.click(view.getByRole('button', { name: 'Send' }));
        await expect(await view.findByText('Tell them why')).toBeVisible();
        await waitFor(() => expect(field).toHaveFocus());
        await expect(field).toHaveAccessibleDescription('Tell them why');
        await userEvent.type(field, 'No budget');
        await waitFor(() =>
            expect(view.queryByText('Tell them why')).toBeNull(),
        );

        // Sent once the form is open, once however often it is pressed.
        view.getByRole('button', { name: 'Send' }).click();
        view.getByRole('button', { name: 'Send' }).click();
        await expect(submit).not.toHaveBeenCalled();
        answer({ data: stateOf() });
        await waitFor(() => expect(submit).toHaveBeenCalledOnce());
        await expect(submit).toHaveBeenCalledWith(WORKSPACE, 'form-1', {
            button: 'send',
            submission: 1,
            values: { reason: 'No budget' },
        });
        await expect(
            await view.findByText('Waiting for Requests…'),
        ).toBeVisible();

        read.mockImplementation(() =>
            answers({
                form: null,
                message: text('Refused, thank you'),
                open: { id: ITEM, number: 12, type: 'task' },
                state: 'done',
                submission: 1,
            }),
        );
        told('done');
        await gone(canvasElement);
        await expect(
            await bodyOf(canvasElement).findByText('Refused, thank you'),
        ).toBeVisible();
        await expect(openPage.mock.calls).toEqual([['/tasks/12']]);
        await waitFor(() =>
            expect(
                bodyOf(canvasElement).getByRole('button', { name: 'Refuse' }),
            ).toHaveFocus(),
        );
    },
};

/** The integration gives the form, then another step. */
export const Steps: Story = {
    args: { form: undefined },
    play: async ({ canvasElement }) => {
        open.mockImplementation(() =>
            answers({ form: null, state: 'waiting' }),
        );
        const view = await press(canvasElement);
        await expect(
            await view.findByText('Waiting for Requests…'),
        ).toBeVisible();
        const waiting = text('Looking for a time...');
        read.mockImplementation(() =>
            answers({
                form: formOf(
                    'Choose a day',
                    [input('text', 'day', 'Day')],
                    [send({ waiting })],
                ),
            }),
        );
        told('open', 0);
        await userEvent.type(
            await view.findByRole('textbox', { name: 'Day' }),
            'Monday',
        );
        // A form without a Cancel button gets one.
        await expect(
            view.getByRole('button', { name: 'Cancel' }),
        ).toBeVisible();
        await userEvent.keyboard('{Control>}{Enter}{/Control}');
        await expect(
            await view.findByText('Looking for a time...'),
        ).toBeVisible();

        read.mockImplementation(() =>
            answers({
                form: formOf('Choose a time', [input('text', 'time', 'Time')]),
                submission: 1,
            }),
        );
        told();
        const title = await view.findByRole('heading', {
            name: 'Choose a time',
        });
        await waitFor(() => expect(title).toHaveFocus());
        await expect(view.getByRole('textbox', { name: 'Time' })).toHaveValue(
            '',
        );
        await expect(view.queryByText('Looking for a time...')).toBeNull();
    },
};

/** What the integration refuses, under the input and over the form. */
export const Errors: Story = {
    play: async ({ canvasElement }) => {
        const view = await press(canvasElement);
        const field = view.getByRole('textbox', { name: 'Reason' });
        await userEvent.type(field, 'No');
        await userEvent.click(view.getByRole('button', { name: 'Send' }));
        read.mockImplementation(() =>
            answers({
                errors: { reason: { text: text('Say more') } },
                message: text('Nothing was sent'),
                submission: 1,
                values: { reason: 'No' },
            }),
        );
        await waitFor(() => expect(submit).toHaveBeenCalledOnce());
        told();
        await expect(await view.findByText('Say more')).toBeVisible();
        await expect(view.getByText('Nothing was sent')).toBeVisible();
        await expect(field).toHaveValue('No');
        await waitFor(() => expect(field).toHaveFocus());
        await userEvent.type(field, ', no budget');
        await waitFor(() => expect(view.queryByText('Say more')).toBeNull());
        await userEvent.click(view.getByRole('button', { name: 'Send' }));
        await waitFor(() =>
            expect(submit).toHaveBeenLastCalledWith(WORKSPACE, 'form-1', {
                button: 'send',
                submission: 2,
                values: { reason: 'No, no budget' },
            }),
        );
    },
};

/** No answer in time: what was typed stays, to try again. */
export const NoAnswer: Story = {
    play: async ({ canvasElement }) => {
        const view = await press(canvasElement);
        const field = view.getByRole('textbox', { name: 'Reason' });
        await userEvent.type(field, 'No budget');
        await userEvent.click(view.getByRole('button', { name: 'Send' }));
        await waitFor(() => expect(submit).toHaveBeenCalledOnce());
        read.mockImplementation(() =>
            answers({
                failure: 'timeout',
                submission: 1,
                values: { reason: 'No budget' },
            }),
        );
        told();
        await expect(
            await view.findByText(/didn’t answer in time/),
        ).toBeVisible();
        await expect(field).toHaveValue('No budget');
        await userEvent.click(view.getByRole('button', { name: 'Send' }));
        await waitFor(() => expect(submit).toHaveBeenCalledTimes(2));
    },
};

/** No first form came: the button can be used again. */
export const NoFirstForm: Story = {
    args: { form: undefined },
    play: async ({ canvasElement }) => {
        open.mockImplementation(() =>
            answers({ form: null, state: 'waiting' }),
        );
        const view = await press(canvasElement);
        await view.findByText('Waiting for Requests…');
        read.mockImplementation(() => answers({ form: null, state: 'failed' }));
        told('failed', 0);
        await expect(
            await view.findByText('Requests didn’t answer.'),
        ).toBeVisible();
        open.mockImplementation(() => answers());
        await userEvent.click(
            view.getByRole('button', { name: 'Start again' }),
        );
        await expect(
            await view.findByRole('textbox', { name: 'Reason' }),
        ).toBeVisible();
    },
};

const AWAY =
    'Requests doesn’t answer right now, or was removed from the channel.';
const OVER =
    'This form can no longer be sent. What you typed is still here: you can copy it.';
/** A 409 of this type, with the server's reason. */
const conflict = (type: string) =>
    refusal(409, { details: ['the server’s reason'], type });

/** The form couldn't be opened, for now: said, and tried again. */
export const NotOpened: Story = {
    play: async ({ canvasElement }) => {
        const view = await press(canvasElement);
        await userEvent.click(view.getByRole('button', { name: 'Cancel' }));
        await gone(canvasElement);
        for (const [type, said] of [
            ['BotUnavailable', AWAY],
            ['Conflict', 'The server’s reason'],
            ['NewerThanThisApp', 'The server’s reason'],
        ]) {
            open.mockRejectedValueOnce(conflict(type));
            const again = await press(canvasElement);
            const field = again.getByRole('textbox', { name: 'Reason' });
            await userEvent.type(field, 'No budget');
            await expect(await again.findByText(said)).toBeVisible();
            await expect(again.queryByText(/no longer/)).toBeNull();
            await userEvent.click(
                again.getByRole('button', { name: 'Try again' }),
            );
            await waitFor(() => expect(again.queryByText(said)).toBeNull());
            await expect(field).toHaveValue('No budget');
            await userEvent.click(
                again.getByRole('button', { name: 'Cancel' }),
            );
            await answerWith(canvasElement, 'Discard');
            await gone(canvasElement);
        }
    },
};

/** Opened too late: what was typed meanwhile can be copied. */
export const OpenedTooLate: Story = {
    play: async ({ canvasElement }) => {
        let refuse: (error: unknown) => void = () => undefined;
        open.mockReturnValueOnce(
            new Promise((_resolve, reject) => (refuse = reject)),
        );
        const view = await press(canvasElement);
        const field = view.getByRole('textbox', { name: 'Reason' });
        await userEvent.type(field, 'No budget');
        refuse(conflict('ButtonOver'));
        await expect(await view.findByText(OVER)).toBeVisible();
        await expect(field).toHaveValue('No budget');
        await expect(field).toHaveAttribute('readonly');
        await expect(view.queryByRole('button', { name: 'Send' })).toBeNull();
        await expect(
            view.queryByRole('button', { name: 'Try again' }),
        ).toBeNull();
    },
};

/** The same without a form to show yet. */
export const OpenedTooLateWithoutForm: Story = {
    args: { form: undefined },
    play: async ({ canvasElement }) => {
        open.mockRejectedValueOnce(conflict('ButtonOver'));
        const view = await press(canvasElement);
        await expect(
            await view.findByText('This button can no longer be used.'),
        ).toBeVisible();
        await expect(view.queryByText(/Waiting for/)).toBeNull();
        await expect(
            view.queryByRole('button', { name: 'Try again' }),
        ).toBeNull();
    },
};

/** Whether leaving the page would be asked about. */
const warnsBeforeLeaving = () => {
    const leaving = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(leaving);
    return leaving.defaultPrevented;
};
const answerWith = async (element: HTMLElement, name: string) =>
    userEvent.click(await bodyOf(element).findByRole('button', { name }));

/** Closing keeps the form, not what was typed since: it asks first. */
export const Closing: Story = {
    play: async ({ canvasElement }) => {
        const body = bodyOf(canvasElement);
        // Nothing typed: nothing asked, by any way out.
        await press(canvasElement);
        await userEvent.keyboard('{Escape}');
        await gone(canvasElement);
        let view = await press(canvasElement);
        // Typed, then removed: the same.
        await userEvent.type(view.getByRole('textbox'), 'a{Backspace}');
        await expect(warnsBeforeLeaving()).toBe(false);
        await userEvent.click(view.getByRole('button', { name: 'Close' }));
        await gone(canvasElement);

        view = await press(canvasElement);
        const field = view.getByRole('textbox', { name: 'Reason' });
        await userEvent.type(field, 'No budget');
        await expect(warnsBeforeLeaving()).toBe(true);
        await userEvent.click(view.getByRole('button', { name: 'Close' }));
        await expect(
            await body.findByText(/The form itself stays open/),
        ).toBeInTheDocument();
        await answerWith(canvasElement, 'Keep editing');
        await windowOf(canvasElement);
        await expect(field).toHaveValue('No budget');
        await userEvent.click(field);
        await userEvent.keyboard('{Escape}');
        await answerWith(canvasElement, 'Discard');
        await gone(canvasElement);
        await expect(warnsBeforeLeaving()).toBe(false);
        // The form is still open, and what was typed is nowhere.
        await expect(cancel).not.toHaveBeenCalled();
        view = await press(canvasElement);
        await expect(open).toHaveBeenCalledOnce();
        await expect(view.getByRole('textbox')).toHaveValue('');
        await expect(
            JSON.stringify({ ...localStorage, ...sessionStorage }),
        ).not.toContain('No budget');
    },
};

/** Opened again: the same step, with the values submitted last. */
export const OpenedAgain: Story = {
    play: async ({ canvasElement }) => {
        let view = await press(canvasElement);
        await userEvent.type(view.getByRole('textbox'), 'Sent');
        await userEvent.click(view.getByRole('button', { name: 'Send' }));
        await view.findByText('Waiting for Requests…');
        // Sent: nothing to lose.
        await expect(warnsBeforeLeaving()).toBe(false);
        const late = {
            failure: 'timeout',
            submission: 1,
            values: { reason: 'Sent' },
        };
        read.mockImplementation(() => answers(late));
        told();
        await view.findByText(/didn’t answer in time/);
        await userEvent.click(view.getByRole('button', { name: 'Close' }));
        await gone(canvasElement);

        view = await press(canvasElement);
        const field = view.getByRole('textbox', { name: 'Reason' });
        await expect(field).toHaveValue('Sent');
        await userEvent.type(field, ', then changed');
        await userEvent.click(view.getByRole('button', { name: 'Close' }));
        await answerWith(canvasElement, 'Discard');
        await gone(canvasElement);
        view = await press(canvasElement);
        await expect(view.getByRole('textbox')).toHaveValue('Sent');
    },
};

/** Open since before this page: the server gives what was submitted. */
export const OpenAlready: Story = {
    play: async ({ canvasElement }) => {
        open.mockImplementation(() =>
            answers({ submission: 1, values: { reason: 'Sent before' } }),
        );
        const view = await press(canvasElement);
        await waitFor(() =>
            expect(view.getByRole('textbox')).toHaveValue('Sent before'),
        );
        await userEvent.click(view.getByRole('button', { name: 'Close' }));
        await gone(canvasElement);
    },
};

/** Only Cancel ends the form; it asks too. */
export const Canceling: Story = {
    play: async ({ canvasElement }) => {
        let view = await press(canvasElement);
        await userEvent.type(view.getByRole('textbox'), 'No budget');
        await userEvent.click(view.getByRole('button', { name: 'Cancel' }));
        await answerWith(canvasElement, 'Keep editing');
        await windowOf(canvasElement);
        await expect(cancel).not.toHaveBeenCalled();
        await userEvent.click(view.getByRole('button', { name: 'Cancel' }));
        await answerWith(canvasElement, 'Discard');
        await gone(canvasElement);
        await expect(cancel.mock.calls).toEqual([[WORKSPACE, 'form-1']]);

        view = await press(canvasElement);
        await expect(view.getByRole('textbox')).toHaveValue('');
        await userEvent.click(view.getByRole('button', { name: 'Cancel' }));
        await gone(canvasElement);
    },
};

const dayForm = formOf('Book a visit', [
    input('date', 'day', 'Day', { rules: { min: 'today' } }),
]);

/** Near midnight: today is the one of the form's zone. */
export const TodayInItsZone: Story = {
    args: { form: dayForm },
    // Storybook's spies call Date.now themselves.
    beforeEach: () => {
        const real = Date.now;
        // 00:30 on January 5 there, still the 4th nearly everywhere.
        Date.now = () => Date.UTC(2027, 0, 4, 10, 30);
        return () => {
            Date.now = real;
        };
    },
    play: async ({ args, canvasElement }) => {
        open.mockImplementation(() =>
            answers({ form: args.form, time_zone: 'Pacific/Kiritimati' }),
        );
        const body = bodyOf(canvasElement);
        const view = await press(canvasElement);
        await waitFor(() =>
            expect(
                view.getByRole('button', { name: 'Send' }),
            ).not.toHaveAttribute('aria-disabled'),
        );
        await userEvent.click(view.getByRole('button', { name: 'Day' }));
        await expect(
            await body.findByRole('button', { name: /January 4/ }),
        ).toBeDisabled();
        const today = body.getByRole('button', { name: /January 5/ });
        await expect(today).toHaveAccessibleName(/^Today/);
        await userEvent.click(today);
        const again = await windowOf(canvasElement);
        await userEvent.click(again.getByRole('button', { name: 'Send' }));
        await waitFor(() => expect(submit).toHaveBeenCalledOnce());
        await expect(submit.mock.lastCall?.[2]).toMatchObject({
            values: { day: '2027-01-05' },
        });
    },
};

const momentForm = formOf('Meet', [
    input('datetime', 'winter', 'Winter', {
        value: '2027-01-04T15:30:00+01:00',
    }),
    input('datetime', 'summer', 'Summer', {
        value: '2027-07-05T15:30:00+02:00',
    }),
]);

/** Moments are shown, typed and sent in the form's zone, which is named. */
export const MomentsInItsZone: Story = {
    args: { form: momentForm },
    play: async ({ args, canvasElement }) => {
        let answer: (value: unknown) => void = () => undefined;
        open.mockReturnValue(new Promise((resolve) => (answer = resolve)));
        const body = bodyOf(canvasElement);
        const view = await press(canvasElement);
        // Not the browser's time meanwhile.
        await expect(
            view.getByRole('button', { name: 'Winter' }),
        ).toBeDisabled();
        await expect(view.queryByText(/2027/)).toBeNull();
        await userEvent.click(view.getByRole('button', { name: 'Send' }));
        await expect(submit).not.toHaveBeenCalled();
        answer({
            data: stateOf({ form: args.form, time_zone: 'America/New_York' }),
        });

        const winter = view.getByRole('button', { name: 'Winter' });
        const summer = view.getByRole('button', { name: 'Summer' });
        await waitFor(() =>
            expect(winter).toHaveTextContent(/Jan 4, 2027, 9:30/),
        );
        await expect(summer).toHaveTextContent(/Jul 5, 2027, 9:30/);
        await expect(winter).toHaveAccessibleDescription(/America\/New York/);
        const change = async (field: HTMLElement, day: RegExp) => {
            await userEvent.click(field);
            await userEvent.click(
                await body.findByRole('button', { name: day }),
            );
            fireEvent.change(body.getByLabelText('Time'), {
                target: { value: '23:15' },
            });
            await userEvent.click(body.getByRole('button', { name: 'Done' }));
            await windowOf(canvasElement);
        };
        await change(winter, /January 6/);
        await change(summer, /July 7/);
        await expect(winter).toHaveTextContent(/Jan 6, 2027, 11:15/);
        await userEvent.click(view.getByRole('button', { name: 'Send' }));
        await waitFor(() => expect(submit).toHaveBeenCalledOnce());
        await expect(submit.mock.lastCall?.[2]).toMatchObject({
            values: {
                summer: '2027-07-07T23:15:00-04:00',
                winter: '2027-01-06T23:15:00-05:00',
            },
        });
    },
};

/** The same zone as the browser's: nothing to say. */
export const BrowserZone: Story = {
    args: { form: momentForm },
    play: async ({ args, canvasElement }) => {
        open.mockImplementation(() =>
            answers({ form: args.form, time_zone: DEVICE_ZONE }),
        );
        const view = await press(canvasElement);
        await expect((await view.findAllByText(/2027/)).length).toBeGreaterThan(
            0,
        );
        await expect(
            canvasElement.ownerDocument.querySelector(
                '[data-slot="bot-form-zone"]',
            ),
        ).toBeNull();
    },
};

/** Something this version doesn't know: never a part of the form. */
export const TooNew: Story = {
    args: {
        form: formOf('Draw', [
            input('text', 'name', 'Name'),
            input('drawing', 'sketch', 'Sketch'),
        ]),
    },
    play: async ({ canvasElement }) => {
        const view = await press(canvasElement);
        await expect(
            view.getByText('Update the app to open this form.'),
        ).toBeVisible();
        await expect(view.queryByRole('textbox')).toBeNull();
        await expect(open).not.toHaveBeenCalled();
    },
};

/** Too late: what was typed can still be read, and copied. */
export const Expired: Story = {
    play: async ({ canvasElement }) => {
        const view = await press(canvasElement);
        const field = view.getByRole('textbox', { name: 'Reason' });
        await userEvent.type(field, 'No budget');
        told('expired', 0);
        await expect(await view.findByText(/it has expired/)).toBeVisible();
        await expect(field).toHaveValue('No budget');
        await expect(field).toHaveAttribute('readonly');
        await expect(view.queryByRole('button', { name: 'Send' })).toBeNull();
        await userEvent.click(
            view.getByRole('button', { name: 'Start again' }),
        );
        // It would lose what can still be copied.
        await answerWith(canvasElement, 'Discard');
        await waitFor(() => expect(open).toHaveBeenCalledTimes(2));
    },
};

/** The rules only the server checks. */
export const RefusedByTheServer: Story = {
    args: {
        form: formOf('Report', [
            input('text', 'code', 'Code', { rules: { pattern: '[A-Z]+' } }),
        ]),
    },
    play: async ({ args, canvasElement }) => {
        open.mockImplementation(() => answers({ form: args.form }));
        submit.mockRejectedValueOnce(
            refusal(422, { fields: { code: ['pattern'] } }),
        );
        const view = await press(canvasElement);
        const field = view.getByRole('textbox', { name: 'Code' });
        await userEvent.type(field, 'abc');
        await userEvent.click(view.getByRole('button', { name: 'Send' }));
        await expect(
            await view.findByText('This value isn’t valid.'),
        ).toBeVisible();
        await waitFor(() => expect(field).toHaveFocus());
    },
};

/** Sent from another device meanwhile: the form says where it is. */
export const SentElsewhere: Story = {
    play: async ({ canvasElement }) => {
        const view = await press(canvasElement);
        await userEvent.type(
            view.getByRole('textbox', { name: 'Reason' }),
            'No budget',
        );
        submit.mockRejectedValueOnce(refusal(409));
        read.mockImplementation(() =>
            answers({ form: formOf('Sure?', []), submission: 1 }),
        );
        await userEvent.click(view.getByRole('button', { name: 'Send' }));
        await expect(
            await view.findByRole('heading', { name: 'Sure?' }),
        ).toBeVisible();
        await expect(view.queryByText('Refused')).toBeNull();
        // Connected again: read again.
        read.mockImplementation(() =>
            answers({ form: formOf('Really?', []), submission: 2 }),
        );
        connected.forEach((listener) =>
            listener({ missed: false, reconnected: true }),
        );
        await expect(
            await view.findByRole('heading', { name: 'Really?' }),
        ).toBeVisible();
    },
};

const refused = {
    form: null,
    message: text('Refused, thank you'),
    open: { id: ITEM, number: 12, type: 'task' },
    state: 'done',
    submission: 1,
};
const approve = {
    name: text('Approve'),
    target: { key: 'approve', type: 'callback' },
};

/** Its button replaced before the end is known: the end is the same. */
export const ReplacedBeforeTheEnd: Story = {
    args: { before: [approve] },
    play: async ({ canvasElement }) => {
        const body = bodyOf(canvasElement);
        const view = await press(canvasElement);
        await userEvent.type(view.getByRole('textbox'), 'No budget');
        await userEvent.click(view.getByRole('button', { name: 'Send' }));
        await view.findByText('Waiting for Requests…');
        // One button for two: the one used is gone.
        edit([filled]);
        await waitFor(() =>
            expect(body.queryByText('Form filled, thanks')).not.toBeNull(),
        );
        await expect(view.getByText('Waiting for Requests…')).toBeVisible();
        read.mockImplementation(() => answers(refused));
        told('done');
        await gone(canvasElement);
        await waitFor(() =>
            expect(body.getByText('Refused, thank you')).toBeVisible(),
        );
        await expect(openPage.mock.calls).toEqual([['/tasks/12']]);
        const button = body.getByRole('button', {
            name: 'Form filled, thanks',
        });
        await expect(button).toHaveAttribute('aria-disabled', 'true');
        await waitFor(() => expect(button).toHaveFocus());
    },
};

/**
 * Dimmed once its form is sent, from the keyboard: at once, though the
 * focus is back on the button, whose outline still shows.
 */
export const DimmedAfterTheForm: Story = {
    play: async ({ canvasElement }) => {
        const body = bodyOf(canvasElement);
        const button = await body.findByRole(
            'button',
            { name: 'Refuse' },
            WAIT,
        );
        const root = canvasElement.ownerDocument.documentElement;
        const wasDark = root.classList.contains('dark');
        const part = button.closest('[data-dim]')!;
        try {
            for (const dark of [false, true]) {
                root.classList.toggle('dark', dark);
                dim(false);
                button.focus();
                await userEvent.keyboard('{Enter}');
                const view = await windowOf(canvasElement);
                const field = view.getByRole('textbox');
                await waitFor(() => expect(field).toHaveFocus());
                await userEvent.keyboard('No budget');
                read.mockImplementation(() =>
                    answers({ ...refused, open: null }),
                );
                submit.mockClear();
                await userEvent.keyboard('{Control>}{Enter}{/Control}');
                await waitFor(() => expect(submit).toHaveBeenCalledOnce());
                await expect(getComputedStyle(part).filter).toBe('none');
                told('done');
                await gone(canvasElement);
                await waitFor(() => expect(button).toHaveFocus());

                dim(true);
                await waitFor(() =>
                    expect(getComputedStyle(part).filter).toBe('grayscale(1)'),
                );
                await expect(button).toHaveFocus();
                await expect(button.matches(':focus-visible')).toBe(true);
                await expect(getComputedStyle(button).outlineStyle).toBe(
                    'solid',
                );
            }
        } finally {
            root.classList.toggle('dark', wasDark);
        }
    },
    // Out of the corner, where Chromium on Linux has the pointer at first:
    // a message under it isn't dimmed.
    render: (args) => (
        <div style={{ padding: 24 }}>
            <DimmedMessage {...args} />
        </div>
    ),
};

/** Its button replaced while the window closes. */
export const ReplacedWhileClosing: Story = {
    args: { before: [approve] },
    play: async ({ canvasElement }) => {
        const body = bodyOf(canvasElement);
        const view = await press(canvasElement);
        await userEvent.type(view.getByRole('textbox'), 'No budget');
        await userEvent.click(view.getByRole('button', { name: 'Send' }));
        await view.findByText('Waiting for Requests…');
        read.mockImplementation(() => answers(refused));
        told('done');
        await waitFor(() => expect(openPage).toHaveBeenCalledOnce());
        edit([filled]);
        await gone(canvasElement);
        await waitFor(() =>
            expect(body.getByText('Refused, thank you')).toBeVisible(),
        );
        await waitFor(() =>
            expect(
                body.getByRole('button', { name: 'Form filled, thanks' }),
            ).toHaveFocus(),
        );
    },
};

/** Its button replaced while someone else fills it in: too late to send. */
export const ReplacedWhileFillingIn: Story = {
    play: async ({ canvasElement }) => {
        const body = bodyOf(canvasElement);
        const view = await press(canvasElement);
        const field = view.getByRole('textbox', { name: 'Reason' });
        await userEvent.type(field, 'No bud');
        edit([filled]);
        await waitFor(() =>
            expect(body.queryByText('Form filled, thanks')).not.toBeNull(),
        );
        await expect(field).toHaveFocus();
        await userEvent.type(field, 'get');

        submit.mockRejectedValue(conflict('ButtonOver'));
        await userEvent.click(view.getByRole('button', { name: 'Send' }));
        await expect(await view.findByText(OVER)).toBeVisible();
        await expect(field).toHaveValue('No budget');
        await expect(field).toBeEnabled();
        await expect(field).toHaveAttribute('readonly');
        await expect(view.queryByRole('button', { name: 'Send' })).toBeNull();
        await expect(submit).toHaveBeenCalledOnce();
        await expect(read).not.toHaveBeenCalled();
        // The button that had the focus is gone: the keyboard stays here.
        await waitFor(() =>
            expect(document.activeElement?.closest('[role="dialog"]')).not.toBe(
                null,
            ),
        );
        // Read again, where it was: still said.
        read.mockImplementation(() => answers({ failure: 'timeout' }));
        connected.forEach((listener) =>
            listener({ missed: false, reconnected: true }),
        );
        await waitFor(() => expect(read).toHaveBeenCalledOnce());
        await expect(await view.findByText(OVER)).toBeVisible();
        // Leaving would lose it: asked, then the focus is on the button.
        await userEvent.click(view.getByRole('button', { name: 'Close' }));
        await answerWith(canvasElement, 'Discard');
        await gone(canvasElement);
        await waitFor(() =>
            expect(
                body.getByRole('button', { name: 'Form filled, thanks' }),
            ).toHaveFocus(),
        );
    },
};

/** Submitted too often, or ended elsewhere: the same as a button gone. */
export const FormOver: Story = {
    play: async ({ canvasElement }) => {
        const view = await press(canvasElement);
        const field = view.getByRole('textbox', { name: 'Reason' });
        await userEvent.type(field, 'No budget');
        submit.mockRejectedValueOnce(conflict('FormOver'));
        await userEvent.click(view.getByRole('button', { name: 'Send' }));
        await expect(await view.findByText(OVER)).toBeVisible();
        await expect(field).toHaveValue('No budget');
        await expect(view.queryByRole('button', { name: 'Send' })).toBeNull();
        // Opened again: asked to the server again.
        await userEvent.click(view.getByRole('button', { name: 'Close' }));
        await answerWith(canvasElement, 'Discard');
        await gone(canvasElement);
        const again = await press(canvasElement);
        await expect(again.queryByText(OVER)).toBeNull();
        await expect(again.getByRole('button', { name: 'Send' })).toBeVisible();
    },
};

/** Refused, but not for good: the form stays, to be sent again. */
export const NotSentForNow: Story = {
    play: async ({ canvasElement }) => {
        const view = await press(canvasElement);
        const field = view.getByRole('textbox', { name: 'Reason' });
        await userEvent.type(field, 'No budget');
        const sendAgain = () =>
            userEvent.click(view.getByRole('button', { name: 'Send' }));
        for (const [type, said, reads] of [
            ['BotUnavailable', AWAY, 0],
            // An older server says it for all: read again, and unchanged.
            ['Conflict', 'The server’s reason', 1],
            ['NewerThanThisApp', 'The server’s reason', 1],
        ] as const) {
            read.mockClear();
            submit.mockRejectedValueOnce(conflict(type));
            await sendAgain();
            await expect(await view.findByText(said)).toBeVisible();
            await expect(view.queryByText(/no longer/)).toBeNull();
            await expect(read).toHaveBeenCalledTimes(reads);
            await expect(field).toHaveValue('No budget');
            await expect(field).not.toHaveAttribute('readonly');
        }
        // After an answer that didn't come in time, too.
        read.mockImplementation(() => answers({ failure: 'timeout' }));
        submit.mockRejectedValueOnce(conflict('Conflict'));
        await sendAgain();
        await waitFor(() => expect(submit).toHaveBeenCalledTimes(4));
        await expect(
            await view.findByText('The server’s reason'),
        ).toBeVisible();
        await sendAgain();
        await expect(
            await view.findByText('Waiting for Requests…'),
        ).toBeVisible();
        await expect(submit.mock.lastCall?.[2]).toMatchObject({
            submission: 1,
            values: { reason: 'No budget' },
        });
    },
};

/** The end leads to a site: the user sees where, and opens it. */
export const DoneWithAnAddress: Story = {
    play: async ({ canvasElement }) => {
        const view = await press(canvasElement);
        await waitFor(() => expect(open).toHaveBeenCalledOnce());
        read.mockImplementation(() =>
            answers({
                form: null,
                message: text('Your ticket is ready'),
                open: { type: 'url', url: 'https://example.com/ticket' },
                state: 'done',
                submission: 1,
            }),
        );
        told('done');
        await expect(
            await view.findByText('Your ticket is ready'),
        ).toBeVisible();
        await expect(
            view.getByRole('link', { name: 'Open (opens in a new tab)' }),
        ).toHaveAttribute('href', 'https://example.com/ticket');
        await expect(
            view.getByText('https://example.com/ticket'),
        ).toBeVisible();
    },
};

const everything = formOf('Everything', [
    input('text', 'name', 'Name', { help: text('As on the badge') }),
    input('email', 'mail', 'Email'),
    input('url', 'site', 'Site'),
    input('phone', 'phone', 'Phone'),
    input('number', 'price', 'Price', { rules: { min: 1 } }),
    input('checkbox', 'terms', 'Terms', { required: true }),
    input('switch', 'news', 'News', { value: true }),
    input('date', 'day', 'Day', { value: '2027-01-04' }),
    input('time', 'hour', 'Hour', { value: '09:30' }),
    input('datetime', 'at', 'At', { value: '2027-01-04T09:30:00+01:00' }),
    input('select', 'size', 'Size', {
        options: [
            { id: 's', label: text('Small') },
            { description: text('Two people'), id: 'l', label: text('Large') },
        ],
    }),
    input('select', 'color', 'Color', {
        display: 'options',
        options: [
            { id: 'red', label: text('Red') },
            { id: 'blue', label: text('Blue') },
        ],
    }),
    input('select', 'days', 'Days', {
        display: 'options',
        multiple: true,
        options: [
            { id: 'mon', label: text('Monday') },
            { id: 'tue', label: text('Tuesday') },
        ],
    }),
    input('text', 'ref', 'Reference', { readonly: true, value: 'R-318' }),
]);

/** Every type of input, and what is sent. */
export const EveryInput: Story = {
    args: { form: everything },
    play: async ({ canvasElement }) => {
        open.mockImplementation(() => answers({ form: everything }));
        const body = bodyOf(canvasElement);
        const view = await press(canvasElement);
        const type = async (name: string, typed: string) => {
            const field = view.getByLabelText(name);
            await userEvent.clear(field);
            await userEvent.type(field, typed);
        };
        await expect(view.getByLabelText('Name')).toHaveAccessibleDescription(
            'As on the badge',
        );
        await type('Name', 'Ann');
        await type('Email', 'ann@');
        await type('Site', 'example.com');
        await type('Phone', '06 12');
        await type('Price', 'abc');
        await userEvent.click(view.getByRole('button', { name: 'Send' }));
        for (const error of [
            'Enter an email address.',
            'Enter a web address that starts with https:// or http://.',
            /^Enter a phone number with its country code/,
            'Enter a number.',
            'Tick this box to continue.',
        ]) {
            await expect(await view.findByText(error)).toBeInTheDocument();
        }
        await expect(submit).not.toHaveBeenCalled();
        await type('Email', 'ann@example.com');
        await type('Site', 'https://example.com');
        await type('Phone', '+33 6 12 34 56 78');
        await type('Price', '0.5');
        await expect(
            await view.findByText('Enter 1 or more.'),
        ).toBeInTheDocument();
        await type('Price', '12.5');
        await userEvent.click(view.getByRole('checkbox', { name: 'Terms' }));
        await userEvent.click(view.getByRole('button', { name: 'Size' }));
        await userEvent.click(
            await body.findByRole('option', { name: /Large/ }),
        );
        await windowOf(canvasElement);
        await userEvent.click(view.getByRole('radio', { name: 'Blue' }));
        await userEvent.click(view.getByRole('checkbox', { name: 'Tuesday' }));
        await expect(view.getByLabelText('Reference')).toHaveAttribute(
            'readonly',
        );
        await userEvent.click(view.getByRole('button', { name: 'Clear Day' }));
        await userEvent.click(view.getByRole('button', { name: 'Send' }));
        await waitFor(() => expect(submit).toHaveBeenCalledOnce());
        await expect(submit.mock.lastCall?.[2]).toMatchObject({
            values: {
                at: '2027-01-04T09:30:00+01:00',
                color: 'blue',
                days: ['tue'],
                hour: '09:30',
                mail: 'ann@example.com',
                name: 'Ann',
                news: true,
                phone: '+33612345678',
                price: 12.5,
                ref: 'R-318',
                site: 'https://example.com',
                size: 'l',
                terms: true,
            },
        });
        await expect(submit.mock.lastCall?.[2]).not.toHaveProperty(
            'values.day',
        );
    },
};

const picks = formOf('Create a task', [
    input('project', 'project', 'Project', { value: HIDDEN }),
    input('member', 'who', 'Assign to', { multiple: true }),
    input('chat', 'chat', 'Channel'),
    input('label', 'label', 'Label', { project: ITEM }),
    input('page', 'page', 'Page'),
]);

/** BusyPeople's own items, and one the user can't see. */
export const Pickers: Story = {
    args: { form: picks },
    play: async ({ canvasElement }) => {
        open.mockImplementation(() => answers({ form: picks }));
        const body = bodyOf(canvasElement);
        const view = await press(canvasElement);
        await expect(await view.findByText('Unavailable')).toBeVisible();
        const pick = async (name: string, search: string, option: RegExp) => {
            await windowOf(canvasElement);
            await userEvent.click(view.getByRole('button', { name }));
            await userEvent.type(await body.findByRole('combobox'), search);
            await userEvent.click(
                await body.findByRole('option', { name: option }, WAIT),
            );
        };
        await pick('Project', 'web', /Website/);
        await expect(await view.findByText('Website')).toBeVisible();
        await pick('Assign to', 'ann', /Ann Lee/);
        await userEvent.keyboard('{Escape}');
        await expect(
            await view.findByRole('button', { name: 'Remove Ann Lee' }, WAIT),
        ).toBeVisible();

        await windowOf(canvasElement);
        await userEvent.click(view.getByRole('button', { name: 'Channel' }));
        await waitFor(() =>
            expect(body.getByRole('option', { name: /lobby/ })).toBeVisible(),
        );
        // End-to-end encrypted: no bot is there.
        await expect(body.queryByRole('option', { name: /secret/ })).toBeNull();
        await userEvent.click(body.getByRole('option', { name: /general/ }));
        await pick('Label', 'bug', /type::bug/);
        await pick('Page', 'hand', /Handbook/);

        await windowOf(canvasElement);
        await userEvent.click(view.getByRole('button', { name: 'Send' }));
        await waitFor(() => expect(submit).toHaveBeenCalledOnce());
        await expect(submit.mock.lastCall?.[2]).toMatchObject({
            values: {
                chat: ITEM,
                label: ITEM,
                page: ITEM,
                project: ITEM,
                who: [ANN],
            },
        });
    },
};

const layout = {
    groups: [
        {
            items: [
                {
                    callout: 'warning',
                    text: text(
                        'Read **this** [guide](https://example.com/guide) <b>first</b>',
                    ),
                    type: 'info',
                },
                input('checkbox', 'later', 'Later'),
                input('text', 'when', 'When', {
                    required: true,
                    visible_if: { equals: true, input: 'later' },
                }),
            ],
        },
        {
            collapsed: true,
            items: [
                input('text', 'more', 'More', {
                    rules: { min_length: 5 },
                    value: 'abc',
                }),
            ],
            title: text('Details'),
        },
        {
            items: [
                {
                    id: 'back',
                    label: text('Back'),
                    type: 'submit',
                    validate: false,
                },
                send({ confirm: text('Send it to everyone?') }),
            ],
        },
    ],
    title: text('Layout'),
    version: 1,
};

/** Conditions, closed groups, texts, and buttons that ask or don't check. */
export const Layout: Story = {
    args: { form: layout },
    play: async ({ canvasElement }) => {
        open.mockImplementation(() => answers({ form: layout }));
        const body = bodyOf(canvasElement);
        const view = await press(canvasElement);
        await expect(view.getByRole('link', { name: 'guide' })).toHaveAttribute(
            'href',
            'https://example.com/guide',
        );
        await expect(
            view.getByText(/\(https:\/\/example\.com\/guide\)/),
        ).toBeVisible();
        // What was typed stays while it is hidden.
        const later = view.getByRole('checkbox', { name: 'Later' });
        await expect(view.queryByLabelText('When')).toBeNull();
        await userEvent.click(later);
        await userEvent.type(await view.findByLabelText('When'), 'Monday');
        await userEvent.click(later);
        await waitFor(() => expect(view.queryByLabelText('When')).toBeNull());
        await userEvent.click(later);
        await expect(await view.findByLabelText('When')).toHaveValue('Monday');
        await userEvent.click(later);

        // An error opens the group it is in.
        await expect(view.queryByLabelText('More')).toBeNull();
        await userEvent.click(view.getByRole('button', { name: 'Send' }));
        const more = await view.findByLabelText('More');
        await expect(
            view.getByText('Enter at least 5 characters.'),
        ).toBeVisible();
        await waitFor(() => expect(more).toHaveFocus());

        // Asked before sending.
        await userEvent.type(more, 'def');
        await userEvent.click(view.getByRole('button', { name: 'Send' }));
        await waitFor(() =>
            expect(body.getByText('Send it to everyone?')).toBeVisible(),
        );
        await expect(submit).not.toHaveBeenCalled();
        await userEvent.click(
            within(body.getByRole('alertdialog')).getByRole('button', {
                name: 'Cancel',
            }),
        );

        // Back checks nothing, and leaves out what is hidden.
        await windowOf(canvasElement);
        await userEvent.clear(more);
        await userEvent.type(more, 'ab');
        await userEvent.click(view.getByRole('button', { name: 'Back' }));
        await waitFor(() =>
            expect(submit.mock.calls).toEqual([
                [
                    WORKSPACE,
                    'form-1',
                    {
                        button: 'back',
                        submission: 1,
                        values: { later: false, more: 'ab' },
                    },
                ],
            ]),
        );
    },
};

/** A sheet from the bottom of a small screen. */
export const SmallScreen: Story = {
    globals: { viewport: { isRotated: false, value: 'mobile1' } },
    play: async ({ canvasElement }) => {
        const view = await press(canvasElement);
        const sheet = canvasElement.ownerDocument.querySelector(
            '[data-slot="sheet-content"]',
        );
        await expect(sheet).toBeVisible();
        const title = view.getByRole('heading', { name: 'Refuse the request' });
        await waitFor(() => expect(title).toHaveFocus());
        fireEvent.click(view.getByRole('button', { name: 'Close' }));
        await gone(canvasElement);
    },
};

/** The icons of its buttons; the Cancel we add has none. */
export const Icons: Story = {
    args: {
        form: formOf(
            'Report',
            [input('text', 'name', 'Name')],
            [
                send({
                    icon: { name: 'arrow-right', position: 'right' },
                    label: text('Next'),
                }),
                send({
                    icon: { name: 'not-an-icon' },
                    id: 'skip',
                    label: text('Skip'),
                    style: undefined,
                }),
                { icon: { name: 'x' }, type: 'cancel' },
            ],
        ),
    },
    play: async ({ args, canvasElement }) => {
        open.mockImplementation(() => answers({ form: args.form }));
        const view = await press(canvasElement);
        const next = view.getByRole('button', { name: 'Next' });
        await waitFor(() =>
            expect(next.lastElementChild).toHaveClass('lucide-arrow-right'),
        );
        await expect(next.lastElementChild).toHaveAttribute(
            'aria-hidden',
            'true',
        );
        await expect(
            view.getByRole('button', { name: 'Skip' }).querySelector('svg'),
        ).toBeNull();
        await waitFor(() =>
            expect(
                view.getByRole('button', { name: 'Cancel' }).firstElementChild,
            ).toHaveClass('lucide-x'),
        );
    },
};

/**
 * A form without a Cancel button gets ours, without an icon. Beside a long
 * label, an icon keeps its size.
 */
export const OurCancelHasNoIcon: Story = {
    args: {
        form: formOf(
            'Report',
            [input('text', 'name', 'Name')],
            [
                send({
                    icon: { name: 'send' },
                    label: text(
                        'Send the report to everyone who asked for it this week',
                    ),
                }),
            ],
        ),
    },
    play: async ({ args, canvasElement }) => {
        open.mockImplementation(() => answers({ form: args.form }));
        const view = await press(canvasElement);
        const button = view.getByRole('button', { name: /^Send the report/ });
        await waitFor(() =>
            expect(button.firstElementChild).toHaveClass('lucide-send'),
        );
        await expect(getComputedStyle(button.firstElementChild!).width).toBe(
            '16px',
        );
        await expect(
            view.getByRole('button', { name: 'Cancel' }).querySelector('svg'),
        ).toBeNull();
    },
};

/** Switches the story below to French. */
function InFrench({ children }: React.PropsWithChildren) {
    const { setLocale } = useI18N();
    React.useEffect(() => {
        setLocale('fr_FR');
    }, [setLocale]);
    return children;
}

/** The integration's texts and ours, in the reader's language. */
export const French: Story = {
    args: {
        form: formOf('Report', [
            input('text', 'name', 'Name', { required: true }),
            input('email', 'mail', 'Email', { value: 'ann' }),
        ]),
    },
    decorators: [
        (Story) => (
            <I18NProvider>
                <InFrench>
                    <Story />
                </InFrench>
            </I18NProvider>
        ),
    ],
    play: async ({ args, canvasElement }) => {
        open.mockImplementation(() => answers({ form: args.form }));
        await userEvent.click(
            await bodyOf(canvasElement).findByRole(
                'button',
                { name: 'Refuse (fr)' },
                WAIT,
            ),
        );
        const view = await windowOf(canvasElement);
        await expect(
            view.getAllByText('Formulaire de Requests')[0],
        ).toBeVisible();
        await userEvent.click(view.getByRole('button', { name: 'Send (fr)' }));
        await expect(
            await view.findByText('Ce champ est obligatoire.'),
        ).toBeVisible();
        await expect(
            view.getByText('Saisissez une adresse e-mail.'),
        ).toBeVisible();
        await expect(
            view.getByRole('button', { name: 'Annuler' }),
        ).toBeVisible();
    },
};
