import * as React from 'react';

import type {
    ChatsApi,
    WorkspacesApi,
    WorkspacesWorkspaceMemberOutput,
} from '@busypeople/server/client/api';
import { ChatActions } from '@busypeople/ui/components/chat-actions';
import APIContext from '@busypeople/ui/hooks/api/context';
import apiDefault from '@busypeople/ui/hooks/api/default';
import BotFormsContext from '@busypeople/ui/hooks/bot-forms/context';
import ChatsContext from '@busypeople/ui/hooks/chats/context';
import chatsDefault from '@busypeople/ui/hooks/chats/default';
import PageLocationContext from '@busypeople/ui/hooks/page-location/context';
import WorkspaceContext, {
    type Workspace,
} from '@busypeople/ui/hooks/workspace/context';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, spyOn, userEvent, waitFor, within } from 'storybook/test';

// A workspace of its own: the member cache is shared between stories.
const WORKSPACE = 'chat-actions-stories';
const BOT = '0190a0e0-0000-7000-8000-0000000000b1';
const ANN = '0190a0e0-0000-7000-8000-0000000000a0';
const ITEM = '0190a0e0-0000-7000-8000-000000000001';
const CALENDAR = '0190a0e0-0000-7000-8000-000000000002';
/** Members are looked up in batches, once a second. */
const WAIT = { timeout: 3000 };

const people: Record<string, Partial<WorkspacesWorkspaceMemberOutput>> = {
    [ANN]: { first_name: 'Ann', kind: 'person', last_name: 'Lee' },
    [BOT]: {
        bot: { handle: 'memo', integration: 'integration-1' },
        first_name: 'Memo',
        kind: 'bot',
    } as Partial<WorkspacesWorkspaceMemberOutput>,
};

const use = fn((..._args: unknown[]): Promise<unknown> => Promise.resolve({}));

const api = {
    ...apiDefault,
    chats: {
        chatsIdMessagesMessageIdActionsPost: use,
    } as unknown as ChatsApi,
    workspaces: {
        workspacesMembersBatchGet: (_w: string, ids: string[] = []) =>
            Promise.resolve({
                data: {
                    list: ids.map((id) => ({ user_id: id, ...people[id] })),
                },
            }),
    } as unknown as WorkspacesApi,
};

/** As a workspace admin, or not (`parameters.admin`). */
const withApp = (
    Story: React.ComponentType,
    { parameters }: { parameters: { admin?: boolean } },
) => (
    <APIContext.Provider value={api}>
        <WorkspaceContext.Provider
            value={{ ready: true, workspace: { id: WORKSPACE } as Workspace }}
        >
            <ChatsContext.Provider
                value={{ ...chatsDefault, workspaceAdmin: !!parameters.admin }}
            >
                <PageLocationContext.Provider
                    value={{ pathname: '/chats/c', search: '?thread=t' }}
                >
                    <Story />
                </PageLocationContext.Provider>
            </ChatsContext.Provider>
        </WorkspaceContext.Provider>
    </APIContext.Provider>
);

const action = (name: string, target: object, fields: object = {}) => ({
    name: { en_US: name, fr_FR: `${name} (fr)` },
    target,
    ...fields,
});

const callback = (name: string, key: string, fields: object = {}) =>
    action(name, { key, type: 'callback' }, fields);

/** What a bot puts in place of a button that is over. */
const disabled = (name: string, fields: object = {}) => ({
    disabled: true,
    name: { en_US: name, fr_FR: `${name} (fr)` },
    ...fields,
});

/** The bot edits its message. */
let edit: (actions: object[]) => void = () => undefined;

/** A message whose buttons change with `edit`. */
function Edited({
    payload,
    ...props
}: React.ComponentProps<typeof ChatActions>) {
    const [now, setNow] = React.useState(payload);
    React.useEffect(() => {
        edit = (actions) => setNow({ actions });
    }, []);
    return <ChatActions {...props} payload={now} />;
}

const later = (ms: number) => new Date(Date.now() + ms).toISOString();

/** An error as the server answers it. */
const refusal = (type: string, detail: string) => ({
    response: {
        data: { details: [detail], message: 'A kind of error', type },
        status: 409,
    },
});

/** Before a wait shows, and for the bot to change its message. */
const SHOWN = 300;
const LIMIT = 3000;

/** Lets React render what just happened. */
const rendered = () =>
    new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
    );

/**
 * Fake timers for the waits of the buttons, only: the ones Storybook and
 * the members' lookup set still run. `storybook/test` has none.
 */
function fakeWaits() {
    let now = 0;
    let last = 0;
    const timers = new Map<number, { at: number; fire: () => void }>();
    const { clearTimeout: clear, setTimeout: set } = window;
    spyOn(window, 'setTimeout').mockImplementation(((
        fire: () => void,
        ms?: number,
        ...rest: unknown[]
    ) => {
        if (ms !== SHOWN && ms !== LIMIT) {
            return set.call(window, fire, ms, ...rest);
        }
        // Negative: never the id of a real one.
        timers.set(--last, { at: now + ms, fire });
        return last;
    }) as typeof window.setTimeout);
    spyOn(window, 'clearTimeout').mockImplementation((id) => {
        if (!timers.delete(Number(id))) clear.call(window, id);
    });
    return {
        advance: async (ms: number) => {
            await rendered();
            now += ms;
            const due = [...timers].filter(([, { at }]) => at <= now);
            due.sort(([, a], [, b]) => a.at - b.at);
            for (const [id, { fire }] of due) {
                if (timers.delete(id)) fire();
            }
            await rendered();
        },
        left: () => timers.size,
    };
}

/** The answers of the server, given by hand. */
function heldAnswers() {
    const held: {
        reject: (err: unknown) => void;
        resolve: (value: unknown) => void;
    }[] = [];
    use.mockImplementation(
        () => new Promise((resolve, reject) => held.push({ reject, resolve })),
    );
    return held;
}

const spinner = (button: HTMLElement) => button.querySelector('.animate-spin');

/** Where the buttons are, and their size. */
const layout = (canvasElement: HTMLElement) =>
    [...canvasElement.querySelectorAll('[role=group] button')].map((b) => {
        const { height, width, x, y } = b.getBoundingClientRect();
        return { height, width, x, y };
    });

const LEFT = { icon: { name: 'bot' } };
const RIGHT = { icon: { name: 'arrow-right', position: 'right' } };

/** Waits for a button to show these, in order: its icons, and `label`. */
const shows = (button: HTMLElement, ...parts: string[]) =>
    waitFor(() =>
        expect(
            [...button.children]
                .filter((child) => !child.matches('.absolute, .sr-only'))
                .map((child) =>
                    child.tagName === 'svg'
                        ? /lucide-(\S+)/.exec(
                              child.getAttribute('class') ?? '',
                          )?.[1]
                        : 'label',
                ),
        ).toEqual(parts),
    );

const meta: Meta<typeof ChatActions> = {
    args: {
        author: BOT,
        canAct: true,
        chatId: 'c',
        messageId: 'm',
        onNavigate: fn(),
        onSettings: fn(() => Promise.resolve()),
        payload: { actions: [callback('Approve', 'approve')] },
    },
    beforeEach: () => {
        use.mockReset();
        use.mockResolvedValue({});
    },
    component: ChatActions,
    decorators: [withApp],
    title: 'UI/ChatActions',
};

export default meta;
type Story = StoryObj<typeof ChatActions>;

/** The four looks. */
export const Styles: Story = {
    args: {
        payload: {
            actions: [
                callback('Approve', 'a', { style: 'primary' }),
                callback('Refuse', 'b', { style: 'danger' }),
                callback('Explain', 'c', { style: 'info' }),
                callback('Later', 'd'),
            ],
        },
    },
    play: async ({ canvas }) => {
        const look = async (name: string) =>
            (await canvas.findByRole('button', { name }, WAIT)).dataset.variant;
        await expect(await look('Approve')).toBe('default');
        await expect(await look('Refuse')).toBe('destructive');
        await expect(await look('Explain')).toBe('info');
        await expect(await look('Later')).toBe('outline');
        await expect(
            canvas.getByRole('group', { name: 'Buttons of the message' }),
        ).toBeVisible();
    },
};

/** Items open in the app: real links, the event over the current page. */
export const Items: Story = {
    args: {
        payload: {
            actions: [
                action('Page', { id: ITEM, type: 'page' }),
                action('Task', { id: ITEM, number: 12, type: 'task' }),
                action('Chat', { id: ITEM, type: 'chat' }),
                action('Project', { id: ITEM, type: 'project' }),
                action('Event', {
                    calendar: CALENDAR,
                    id: ITEM,
                    type: 'event',
                }),
            ],
        },
    },
    play: async ({ args, canvas }) => {
        const href = async (name: string) =>
            (await canvas.findByRole('link', { name }, WAIT)).getAttribute(
                'href',
            );
        await expect(await href('Page')).toBe(`/docs/${ITEM}/open`);
        await expect(await href('Task')).toBe('/tasks/12');
        await expect(await href('Chat')).toBe(`/chats/${ITEM}`);
        await expect(await href('Project')).toBe(`/projects/${ITEM}`);
        await expect(await href('Event')).toBe(
            `/chats/c?thread=t&event=${ITEM}&event_calendar=${CALENDAR}`,
        );
        const link = canvas.getByRole('link', { name: 'Page' });
        link.addEventListener('click', (e) => e.preventDefault());
        await userEvent.click(link);
        await expect(args.onNavigate).toHaveBeenCalledOnce();
    },
};

/** A site, in a new tab, its address said on hover and focus. */
export const Site: Story = {
    args: {
        payload: {
            actions: [
                action('Report', {
                    type: 'url',
                    url: 'https://example.com/report',
                }),
                action('Unsafe', { type: 'url', url: 'javascript:alert(1)' }),
                action('Plain', { type: 'url', url: 'http://example.com' }),
            ],
        },
    },
    play: async ({ canvas, canvasElement }) => {
        const link = await canvas.findByRole(
            'link',
            { name: 'Report (opens in a new tab)' },
            WAIT,
        );
        await expect(link).toHaveAttribute(
            'href',
            'https://example.com/report',
        );
        await expect(link).toHaveAttribute('target', '_blank');
        await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
        await expect(canvas.queryByText('Unsafe')).toBeNull();
        await expect(canvas.queryByText('Plain')).toBeNull();
        await userEvent.tab();
        await expect(link).toHaveFocus();
        const body = within(canvasElement.ownerDocument.body);
        await expect(await body.findByRole('tooltip')).toHaveTextContent(
            'https://example.com/report',
        );
    },
};

const adminActions = {
    actions: [
        action('Set up', { type: 'settings' }),
        action('Integration', { type: 'integration' }),
        action('Reminders', { type: 'reminders' }),
    ],
};

/** Admins manage the integration from its messages. */
export const ForAdmins: Story = {
    args: { payload: adminActions },
    parameters: { admin: true },
    play: async ({ args, canvas }) => {
        await userEvent.click(
            await canvas.findByRole('button', { name: 'Set up' }, WAIT),
        );
        await expect(args.onSettings).toHaveBeenCalledOnce();
        await expect(args.onSettings).toHaveBeenCalledWith('integration-1');
        await expect(
            canvas.getByRole('link', { name: 'Integration' }),
        ).toHaveAttribute('href', '/workspace/integrations/integration-1');
    },
};

/** Others don't see those buttons. */
export const ForMembers: Story = {
    args: { payload: adminActions },
    play: async ({ canvas }) => {
        await expect(
            await canvas.findByRole('link', { name: 'Reminders' }, WAIT),
        ).toHaveAttribute('href', '/reminders');
        await expect(canvas.queryByText('Set up')).toBeNull();
        await expect(canvas.queryByText('Integration')).toBeNull();
    },
};

/** Tells the bot once, however fast it is clicked, from the keyboard too. */
export const Callback: Story = {
    play: async ({ canvas }) => {
        let answer: (value: unknown) => void = () => undefined;
        use.mockReturnValue(new Promise((resolve) => (answer = resolve)));
        const button = await canvas.findByRole(
            'button',
            { name: 'Approve' },
            WAIT,
        );
        button.click();
        button.click();
        const waiting = await waitFor(() => {
            const b = canvas.getByRole('button', { name: 'Approve' });
            if (b.getAttribute('aria-busy') !== 'true') throw new Error('idle');
            return b;
        });
        await expect(waiting).toHaveAttribute('aria-disabled', 'true');
        await userEvent.click(waiting);
        await expect(use).toHaveBeenCalledOnce();
        await expect(use).toHaveBeenCalledWith(WORKSPACE, 'c', 'm', {
            key: 'approve',
        });
        await expect(canvas.getByRole('status')).toHaveTextContent('Sending…');
        answer({});
        await waitFor(() =>
            expect(canvas.getByRole('status')).toHaveTextContent(
                'Sent to the bot.',
            ),
        );
        // It works again, once the bot had time to act: only `once` ones
        // don't.
        const again = canvas.getByRole('button', { name: 'Approve' });
        await waitFor(
            () => expect(again).not.toHaveAttribute('aria-disabled'),
            { timeout: 5000 },
        );
        again.focus();
        await userEvent.keyboard('{Enter}');
        await waitFor(() => expect(use).toHaveBeenCalledTimes(2));
    },
};

const two = {
    actions: [callback('Approve', 'approve'), callback('Refuse', 'refuse')],
};

/** A fast bot: nothing moves nor flashes, and one click is sent. */
export const FastAnswer: Story = {
    args: { payload: two },
    play: async ({ canvas, canvasElement }) => {
        const button = await canvas.findByRole(
            'button',
            { name: 'Approve' },
            WAIT,
        );
        const before = layout(canvasElement);
        const clock = fakeWaits();
        const answers = heldAnswers();
        button.click();
        button.click();
        await clock.advance(80);
        answers[0].resolve({});
        await clock.advance(SHOWN - 81);
        // Answered, but the bot hasn't acted: still blocked, unseen.
        await expect(button).toHaveAttribute('aria-busy', 'true');
        await expect(button).not.toHaveClass('opacity-50');
        await expect(spinner(button)).toBeNull();
        await expect(layout(canvasElement)).toEqual(before);
        button.click();
        edit([disabled('Approved')]);
        await expect(
            await canvas.findByRole('button', { name: 'Approved' }),
        ).not.toHaveAttribute('aria-busy');
        await expect(clock.left()).toBe(0);
        await expect(use).toHaveBeenCalledOnce();
    },
    render: (args) => <Edited {...args} />,
};

/**
 * A slow server: the spinner comes after a moment, over the label, and
 * stays until the bot changes its message. The other button still works.
 */
export const SlowAnswer: Story = {
    args: { payload: two },
    play: async ({ canvas, canvasElement }) => {
        const button = await canvas.findByRole(
            'button',
            { name: 'Approve' },
            WAIT,
        );
        const before = layout(canvasElement);
        const clock = fakeWaits();
        const answers = heldAnswers();
        button.focus();
        await userEvent.keyboard('{Enter}');
        await clock.advance(SHOWN - 1);
        await expect(spinner(button)).toBeNull();
        await clock.advance(1);
        await expect(spinner(button)).toBeVisible();
        await expect(button).toHaveClass('opacity-50');
        // Same place, same size, same name, and the focus is still there.
        await expect(layout(canvasElement)).toEqual(before);
        await expect(button).toHaveAccessibleName('Approve');
        await expect(button).toHaveFocus();
        await expect(canvas.getByRole('status')).toHaveTextContent('Sending…');

        const other = canvas.getByRole('button', { name: 'Refuse' });
        await expect(other).not.toHaveAttribute('aria-disabled');
        other.click();
        await expect(use).toHaveBeenCalledTimes(2);

        answers[0].resolve({});
        await clock.advance(LIMIT - 1);
        await expect(spinner(button)).toBeVisible();
        edit([callback('Approved', 'approve')]);
        const changed = await canvas.findByRole('button', { name: 'Approved' });
        await expect(changed).not.toHaveAttribute('aria-disabled');
        await expect(spinner(changed)).toBeNull();
        await expect(clock.left()).toBe(0);
    },
    render: (args) => <Edited {...args} />,
};

/** The bot was faster than the server's answer: no wait after it. */
export const ChangedBeforeTheAnswer: Story = {
    play: async ({ canvas }) => {
        const button = await canvas.findByRole(
            'button',
            { name: 'Approve' },
            WAIT,
        );
        const clock = fakeWaits();
        const answers = heldAnswers();
        button.click();
        await clock.advance(SHOWN);
        await expect(spinner(button)).toBeVisible();
        edit([callback('Undo', 'approve')]);
        const undo = await canvas.findByRole('button', { name: 'Undo' });
        await expect(undo).not.toHaveAttribute('aria-busy');
        answers[0].resolve({});
        await clock.advance(SHOWN);
        await expect(undo).not.toHaveAttribute('aria-busy');
        await expect(clock.left()).toBe(0);

        // Used again before an old answer: that one doesn't end this wait.
        undo.click();
        await rendered();
        edit([callback('Redo', 'approve')]);
        const redo = await canvas.findByRole('button', { name: 'Redo' });
        redo.click();
        await clock.advance(SHOWN);
        answers[1].reject(refusal('Conflict', 'over'));
        await clock.advance(LIMIT);
        await expect(spinner(redo)).toBeVisible();
        answers[2].resolve({});
        await clock.advance(LIMIT);
        await expect(redo).not.toHaveAttribute('aria-busy');
        await expect(use).toHaveBeenCalledTimes(3);
    },
    render: (args) => <Edited {...args} />,
};

/** The bot changes nothing: usable again after a while. */
export const NothingChanges: Story = {
    play: async ({ canvas }) => {
        const button = await canvas.findByRole(
            'button',
            { name: 'Approve' },
            WAIT,
        );
        const clock = fakeWaits();
        button.click();
        await clock.advance(LIMIT - 1);
        await expect(spinner(button)).toBeVisible();
        button.click();
        await expect(use).toHaveBeenCalledOnce();
        await clock.advance(1);
        await expect(spinner(button)).toBeNull();
        await expect(button).not.toHaveAttribute('aria-disabled');
        await expect(clock.left()).toBe(0);
        button.click();
        await expect(use).toHaveBeenCalledTimes(2);
    },
};

/** An error ends the wait at once, whether it showed or not. */
export const ErrorEndsTheWait: Story = {
    play: async ({ canvas }) => {
        const button = await canvas.findByRole(
            'button',
            { name: 'Approve' },
            WAIT,
        );
        const clock = fakeWaits();
        const answers = heldAnswers();
        for (const [index, ms] of [50, SHOWN].entries()) {
            button.click();
            await clock.advance(ms);
            await expect(canvas.queryByRole('alert')).toBeNull();
            answers[index].reject(refusal('ButtonOver', 'over'));
            await expect(await canvas.findByRole('alert')).toHaveTextContent(
                'This button can no longer be used.',
            );
            await expect(button).not.toHaveAttribute('aria-busy');
            await expect(spinner(button)).toBeNull();
            await expect(clock.left()).toBe(0);
        }
    },
};

/** Works once: its check mark as soon as the server answers. */
export const OnceDoesNotWait: Story = {
    args: {
        payload: { actions: [callback('Approve', 'approve', { once: true })] },
    },
    play: async ({ canvas }) => {
        const button = await canvas.findByRole(
            'button',
            { name: 'Approve' },
            WAIT,
        );
        const clock = fakeWaits();
        button.click();
        button.click();
        await waitFor(() =>
            expect(button.querySelector('.lucide-check')).toBeVisible(),
        );
        await expect(button).toHaveAttribute('aria-disabled', 'true');
        await expect(button).not.toHaveAttribute('aria-busy');
        await expect(clock.left()).toBe(0);
        await expect(use).toHaveBeenCalledOnce();
    },
};

/** The message is removed while a button waits: no timer stays behind. */
export const RemovedWhileWaiting: Story = {
    play: async ({ canvas }) => {
        const find = () =>
            canvas.findByRole('button', { name: 'Approve' }, WAIT);
        const first = await find();
        const clock = fakeWaits();
        const answers = heldAnswers();
        // Removed after the answer, then before it.
        first.click();
        answers[0].resolve({});
        await rendered();
        await expect(clock.left()).toBe(2);
        edit([]);
        await waitFor(() => expect(first).not.toBeInTheDocument());
        await waitFor(() => expect(clock.left()).toBe(0));

        edit([callback('Approve', 'approve')]);
        const second = await find();
        second.click();
        await expect(clock.left()).toBe(1);
        edit([]);
        await waitFor(() => expect(second).not.toBeInTheDocument());
        await waitFor(() => expect(clock.left()).toBe(0));
        answers[1].resolve({});
        await rendered();
        await expect(clock.left()).toBe(0);
    },
    render: (args) => <Edited {...args} />,
};

/** The settings wait for their own work, not for the message. */
export const SettingsWait: Story = {
    args: {
        payload: {
            actions: [
                action('Set up', { type: 'settings' }),
                callback('Later', 'later'),
            ],
        },
    },
    parameters: { admin: true },
    play: async ({ args, canvas, canvasElement }) => {
        const button = await canvas.findByRole(
            'button',
            { name: 'Set up' },
            WAIT,
        );
        const before = layout(canvasElement);
        const clock = fakeWaits();
        let opened: () => void = () => undefined;
        const settings = args.onSettings as ReturnType<typeof fn>;
        settings.mockReturnValueOnce(
            new Promise<void>((resolve) => (opened = resolve)),
        );
        button.click();
        button.click();
        await clock.advance(SHOWN - 1);
        await expect(spinner(button)).toBeNull();
        await clock.advance(1);
        await expect(spinner(button)).toBeVisible();
        await expect(layout(canvasElement)).toEqual(before);
        edit([action('Set up', { type: 'settings' })]);
        await clock.advance(LIMIT);
        await expect(spinner(button)).toBeVisible();
        opened();
        await waitFor(() => expect(spinner(button)).toBeNull());
        await expect(button).not.toHaveAttribute('aria-disabled');
        await expect(clock.left()).toBe(0);
        await expect(settings).toHaveBeenCalledOnce();
    },
    render: (args) => <Edited {...args} />,
};

const openForm = fn();
const withForms = (Story: React.ComponentType) => (
    <BotFormsContext.Provider value={{ open: openForm }}>
        <Story />
    </BotFormsContext.Provider>
);
const refuse = {
    actions: [
        action('Refuse', { key: 'refuse', type: 'form' }),
        action(
            'Late',
            { key: 'late', type: 'form' },
            { expires_at: later(-1) },
        ),
    ],
};

/** Opens a form of the bot; the message keeps its button. */
export const OpensAForm: Story = {
    args: { payload: refuse },
    decorators: [withForms],
    play: async ({ canvas }) => {
        openForm.mockClear();
        const button = await canvas.findByRole(
            'button',
            { name: 'Refuse' },
            WAIT,
        );
        await expect(button).toHaveAttribute('aria-haspopup', 'dialog');
        await userEvent.click(button);
        await expect(openForm).toHaveBeenCalledOnce();
        await expect(openForm.mock.lastCall?.[0]).toMatchObject({
            chatId: 'c',
            key: 'refuse',
            messageId: 'm',
            name: 'Memo',
        });
        await userEvent.click(canvas.getByRole('button', { name: /Late/ }));
        await expect(openForm).toHaveBeenCalledOnce();
        await expect(use).not.toHaveBeenCalled();
    },
};

/** Who can't use the buttons can't open the forms. */
export const FormNotAllowed: Story = {
    args: { canAct: false, payload: refuse },
    decorators: [withForms],
    play: async ({ canvas }) => {
        openForm.mockClear();
        const button = await canvas.findByRole(
            'button',
            { name: /Refuse/ },
            WAIT,
        );
        await expect(button).toHaveAttribute('aria-disabled', 'true');
        await userEvent.click(button);
        await expect(openForm).not.toHaveBeenCalled();
    },
};

/** Refused: over, or only for now, by the error's type; else its reason. */
export const Refused: Story = {
    play: async ({ canvas }) => {
        const button = await canvas.findByRole(
            'button',
            { name: 'Approve' },
            WAIT,
        );
        for (const [type, said] of [
            ['ButtonOver', 'This button can no longer be used.'],
            [
                'BotUnavailable',
                'Memo doesn’t answer right now, or was removed from the channel.',
            ],
            // An older server says it for all, and a newer one says more.
            ['Conflict', 'The server’s reason'],
            ['NewerThanThisApp', 'The server’s reason'],
        ]) {
            use.mockRejectedValueOnce(refusal(type, 'the server’s reason'));
            await userEvent.click(button);
            await waitFor(() =>
                expect(canvas.getByRole('alert')).toHaveTextContent(
                    new RegExp(`^${said}$`),
                ),
            );
        }
        // Pressed again: it works, and nothing is said any more.
        await userEvent.click(button);
        await waitFor(() => expect(canvas.queryByRole('alert')).toBeNull());
        await expect(use).toHaveBeenCalledTimes(5);
    },
};

/**
 * Works once: disabled as soon as it is sent, then says who used it, when
 * the message changes. The focus stays on it.
 */
export const Once: Story = {
    args: { payload: undefined },
    play: async ({ canvas }) => {
        const button = await canvas.findByRole(
            'button',
            { name: 'Approve' },
            WAIT,
        );
        button.focus();
        await userEvent.keyboard('{Enter}');
        await waitFor(() =>
            expect(canvas.getByRole('status')).toHaveTextContent(
                'Sent to the bot.',
            ),
        );
        const sent = canvas.getByRole('button', { name: 'Approve' });
        await expect(sent).toHaveAttribute('aria-disabled', 'true');
        await userEvent.click(sent);
        await expect(use).toHaveBeenCalledOnce();

        await userEvent.click(
            canvas.getByRole('button', { name: 'message.updated' }),
        );
        const line = await canvas.findByText(
            /“Approve” used by Ann Lee, Dec 29, 2026/,
            {},
            WAIT,
        );
        const used = canvas.getByRole('button', { name: 'Approve' });
        await expect(used).toHaveAttribute('aria-disabled', 'true');
        await expect(used).toHaveAttribute('aria-describedby', line.id);
        await userEvent.click(used);
        await expect(use).toHaveBeenCalledOnce();
    },
    render: function Updated(args) {
        const [used, setUsed] = React.useState(false);
        return (
            <>
                <ChatActions
                    {...args}
                    payload={{
                        actions: [
                            callback('Approve', 'approve', {
                                once: true,
                                used: used
                                    ? { at: '2026-12-29T10:00:00Z', by: ANN }
                                    : undefined,
                            }),
                        ],
                    }}
                />
                <button type="button" onClick={() => setUsed(true)}>
                    message.updated
                </button>
            </>
        );
    },
};

/** Expired before, or while it shows: a link leads nowhere any more. */
export const Expired: Story = {
    play: async ({ canvas }) => {
        const past = await canvas.findByRole(
            'button',
            { name: 'Old (expired)' },
            WAIT,
        );
        await expect(past).toHaveAttribute('aria-disabled', 'true');
        await userEvent.click(past);
        await expect(use).not.toHaveBeenCalled();
        await expect(canvas.getByRole('link', { name: 'Notes' })).toBeVisible();
        await expect(
            await canvas.findByRole(
                'button',
                { name: 'Notes (expired)' },
                { timeout: 6000 },
            ),
        ).toHaveAttribute('aria-disabled', 'true');
        await expect(canvas.queryByRole('link')).toBeNull();
        // Weeks away, past what a timer waits: still there.
        await expect(
            canvas.getByRole('button', { name: 'Far' }),
        ).not.toHaveAttribute('aria-disabled');
    },
    render: function Expiring(args) {
        const [payload] = React.useState(() => ({
            actions: [
                callback('Old', 'old', { expires_at: later(-1000) }),
                action(
                    'Notes',
                    { id: ITEM, type: 'page' },
                    { expires_at: later(3500) },
                ),
                callback('Far', 'far', { expires_at: later(90 * 86_400_000) }),
            ],
        }));
        return <ChatActions {...args} payload={payload} />;
    },
};

/** Disabled by the bot: everyone reads its name, and it does nothing. */
export const Disabled: Story = {
    args: {
        payload: {
            actions: [
                disabled('Form filled, thanks', { style: 'info' }),
                callback('Approve', 'approve'),
                disabled('Closed'),
                action('Notes', { id: ITEM, type: 'page' }),
            ],
        },
    },
    play: async ({ args, canvas }) => {
        const filled = await canvas.findByRole(
            'button',
            { name: 'Form filled, thanks' },
            WAIT,
        );
        const closed = canvas.getByRole('button', { name: 'Closed' });
        await expect(filled).toHaveAttribute('data-variant', 'info');
        await expect(closed).toHaveAttribute('data-variant', 'outline');
        for (const button of [filled, closed]) {
            await expect(button).toHaveAttribute('aria-disabled', 'true');
            await expect(button).not.toHaveAttribute('aria-describedby');
            await expect(button.querySelector('svg')).toBeNull();
            await userEvent.click(button);
            await expect(button).toHaveFocus();
            await userEvent.keyboard('{Enter} ');
        }
        await expect(canvas.queryByText(/used by/)).toBeNull();
        await expect(use).not.toHaveBeenCalled();
        await expect(args.onNavigate).not.toHaveBeenCalled();

        // In the keyboard's way, and the others still work.
        filled.focus();
        await userEvent.tab();
        const approve = canvas.getByRole('button', { name: 'Approve' });
        await expect(approve).toHaveFocus();
        await userEvent.tab();
        await expect(closed).toHaveFocus();
        await userEvent.click(approve);
        await waitFor(() => expect(use).toHaveBeenCalledOnce());
        await expect(canvas.getByRole('link', { name: 'Notes' })).toBeVisible();
    },
};

/** The buttons replaced by a disabled one: the focus stays there. */
export const ReplacedByDisabled: Story = {
    args: {
        payload: {
            actions: [
                callback('Approve', 'approve'),
                callback('Refuse', 'refuse'),
            ],
        },
    },
    play: async ({ canvas }) => {
        const refuse = await canvas.findByRole(
            'button',
            { name: 'Refuse' },
            WAIT,
        );
        refuse.focus();
        await userEvent.keyboard('{Enter}');
        await waitFor(() => expect(use).toHaveBeenCalledOnce());
        edit([disabled('Refused')]);
        const refused = await canvas.findByRole('button', { name: 'Refused' });
        await waitFor(() => expect(refused).toHaveFocus());
        // One for one: the same.
        edit([disabled('Refused, thanks')]);
        await expect(
            await canvas.findByRole('button', { name: 'Refused, thanks' }),
        ).toHaveFocus();
        // Not taken from elsewhere.
        refused.blur();
        edit([action('Notes', { id: ITEM, type: 'page' })]);
        await expect(
            await canvas.findByRole('link', { name: 'Notes' }),
        ).not.toHaveFocus();
    },
    render: (args) => <Edited {...args} />,
};

/** Whether it was used is what the message says, not what happened here. */
export const UsedIsTheMessages: Story = {
    args: {
        payload: { actions: [callback('Approve', 'approve', { once: true })] },
    },
    play: async ({ canvas }) => {
        const button = (name = 'Approve') =>
            canvas.findByRole('button', { name }, WAIT);
        const used = { at: '2026-12-29T10:00:00Z', by: ANN };
        let answer: (value: unknown) => void = () => undefined;
        use.mockReturnValue(new Promise((resolve) => (answer = resolve)));
        await userEvent.click(await button());
        // Edited before the answer: the same key, for anyone now.
        edit([callback('Approve', 'approve')]);
        answer({});
        await expect(
            await canvas.findByText('Sent to the bot.'),
        ).toBeInTheDocument();
        await expect(await button()).not.toHaveAttribute('aria-disabled');
        // Given again with the same key: still used, says the server.
        edit([callback('Approve again', 'approve', { once: true, used })]);
        await expect(await button('Approve again')).toHaveAttribute(
            'aria-disabled',
            'true',
        );
        await expect(
            await canvas.findByText(
                /“Approve again” used by Ann Lee/,
                {},
                WAIT,
            ),
        ).toBeVisible();
    },
    render: (args) => <Edited {...args} />,
};

/** Read without being able to act (a preview, a closed chat): links work. */
export const CannotAct: Story = {
    args: {
        canAct: false,
        payload: {
            actions: [
                callback('Approve', 'approve'),
                action('Notes', { id: ITEM, type: 'page' }),
            ],
        },
    },
    play: async ({ canvas }) => {
        const button = await canvas.findByRole(
            'button',
            { name: 'Approve' },
            WAIT,
        );
        await expect(button).toHaveAttribute('aria-disabled', 'true');
        await userEvent.click(button);
        await expect(use).not.toHaveBeenCalled();
        await expect(canvas.getByRole('link', { name: 'Notes' })).toBeVisible();
    },
};

/** An earlier version: its buttons show, none can be used. */
export const Past: Story = {
    args: {
        past: true,
        payload: {
            actions: [
                callback('Approve', 'approve', {
                    ...LEFT,
                    style: 'primary',
                }),
                action('Report', { type: 'url', url: 'https://example.com' }),
                disabled('Closed', RIGHT),
            ],
        },
    },
    play: async ({ canvas }) => {
        await expect(
            await canvas.findByRole('button', { name: 'Approve' }, WAIT),
        ).toBeDisabled();
        await expect(
            canvas.getByRole('button', { name: 'Closed' }),
        ).toBeDisabled();
        await expect(
            canvas.getByRole('button', { name: 'Report' }),
        ).toBeDisabled();
        // The icons are the ones of that version.
        await shows(
            canvas.getByRole('button', { name: 'Approve' }),
            'bot',
            'label',
        );
        await shows(
            canvas.getByRole('button', { name: 'Closed' }),
            'label',
            'arrow-right',
        );
        await expect(canvas.queryByRole('link')).toBeNull();
    },
};

/** Long names wrap instead of running out of a small screen. */
export const Narrow: Story = {
    args: {
        payload: {
            actions: [
                callback('W'.repeat(64), 'a', { style: 'primary' }),
                callback(
                    'Approve the request and tell everyone who asked for it',
                    'b',
                    { ...RIGHT, style: 'info' },
                ),
                callback('Refuse', 'c', { ...LEFT, style: 'danger' }),
                callback('Later', 'd'),
            ],
        },
    },
    decorators: [
        (Story) => (
            <div data-testid="narrow" style={{ width: 240 }}>
                <Story />
            </div>
        ),
    ],
    play: async ({ canvas }) => {
        await canvas.findByRole('button', { name: 'Refuse' }, WAIT);
        const box = canvas.getByTestId('narrow');
        await expect(box.scrollWidth).toBeLessThanOrEqual(box.clientWidth);
    },
};

/** The bot's icon on each kind of button, which keeps its name. */
export const Icons: Story = {
    args: {
        payload: {
            actions: [
                callback('Approve', 'a', { ...LEFT, style: 'primary' }),
                action('Refuse', { key: 'b', type: 'form' }, RIGHT),
                action('Page', { id: ITEM, type: 'page' }, LEFT),
                action(
                    'Report',
                    { type: 'url', url: 'https://example.com' },
                    LEFT,
                ),
                action(
                    'Site',
                    { type: 'url', url: 'https://example.com' },
                    RIGHT,
                ),
            ],
        },
    },
    play: async ({ canvas }) => {
        const approve = await canvas.findByRole(
            'button',
            { name: 'Approve' },
            WAIT,
        );
        await shows(approve, 'bot', 'label');
        await shows(
            canvas.getByRole('button', { name: 'Refuse' }),
            'label',
            'arrow-right',
        );
        const link = (name: string) => canvas.getByRole('link', { name });
        await shows(link('Page'), 'bot', 'label');
        await shows(
            link('Report (opens in a new tab)'),
            'bot',
            'label',
            'external-link',
        );
        await shows(
            link('Site (opens in a new tab)'),
            'external-link',
            'label',
            'arrow-right',
        );
    },
};

/** The same, on the buttons that manage the integration. */
export const IconsForAdmins: Story = {
    args: {
        payload: {
            actions: [
                action('Set up', { type: 'settings' }, LEFT),
                action('Integration', { type: 'integration' }, RIGHT),
                action('Reminders', { type: 'reminders' }, LEFT),
            ],
        },
    },
    parameters: { admin: true },
    play: async ({ canvas }) => {
        await shows(
            await canvas.findByRole('button', { name: 'Set up' }, WAIT),
            'bot',
            'label',
            'external-link',
        );
        await shows(
            canvas.getByRole('link', { name: 'Integration' }),
            'label',
            'arrow-right',
        );
        await shows(
            canvas.getByRole('link', { name: 'Reminders' }),
            'bot',
            'label',
        );
    },
};

/**
 * Waiting, the icon hides with the label; used, our check takes its place.
 * The button keeps its size all along.
 */
export const IconsWhileUsed: Story = {
    args: {
        payload: {
            actions: [
                callback('Approve', 'a', { ...LEFT, once: true }),
                callback('Next', 'b', { ...RIGHT, once: true }),
            ],
        },
    },
    play: async ({ canvas, canvasElement }) => {
        const approve = await canvas.findByRole(
            'button',
            { name: 'Approve' },
            WAIT,
        );
        const next = canvas.getByRole('button', { name: 'Next' });
        await shows(approve, 'bot', 'label');
        await shows(next, 'label', 'arrow-right');
        const before = layout(canvasElement);
        const clock = fakeWaits();
        const answers = heldAnswers();
        approve.click();
        next.click();
        await clock.advance(SHOWN);
        for (const [button, icon] of [
            [approve, '.lucide-bot'],
            [next, '.lucide-arrow-right'],
        ] as const) {
            await expect(spinner(button)).toBeVisible();
            await expect(button.querySelector(icon)).toHaveClass('opacity-0');
        }
        await expect(layout(canvasElement)).toEqual(before);

        for (const { resolve } of answers) resolve({});
        await shows(approve, 'check', 'label');
        await shows(next, 'label', 'check');
        await expect(layout(canvasElement)).toEqual(before);
        // As the message then says it.
        const used = { at: '2026-12-29T10:00:00Z', by: ANN };
        edit([
            callback('Approve', 'a', { ...LEFT, once: true, used }),
            callback('Next', 'b', { ...RIGHT, once: true, used }),
        ]);
        await canvas.findByText(/“Next” used by Ann Lee/, {}, WAIT);
        await shows(approve, 'check', 'label');
        await shows(next, 'label', 'check');
        await expect(layout(canvasElement)).toEqual(before);
    },
    render: (args) => <Edited {...args} />,
};

/** Disabled, expired, or not for this person: greyed out with the label. */
export const IconsOfUnusable: Story = {
    args: {
        canAct: false,
        payload: {
            actions: [
                disabled('Closed', LEFT),
                callback('Old', 'a', { ...RIGHT, expires_at: later(-1000) }),
                callback('Approve', 'b', LEFT),
                disabled('Plain', { icon: { name: 'not-an-icon' } }),
            ],
        },
    },
    play: async ({ canvas }) => {
        const closed = await canvas.findByRole(
            'button',
            { name: 'Closed' },
            WAIT,
        );
        const old = canvas.getByRole('button', { name: 'Old (expired)' });
        const approve = canvas.getByRole('button', { name: 'Approve' });
        await shows(closed, 'bot', 'label');
        await shows(old, 'label', 'arrow-right');
        await shows(approve, 'bot', 'label');
        await shows(canvas.getByRole('button', { name: 'Plain' }), 'label');
        for (const button of [closed, old, approve]) {
            await expect(button).toHaveClass('opacity-50');
            await expect(button).toHaveAttribute('aria-disabled', 'true');
        }
    },
};

/** Someone who isn't a bot: no button, whatever the message carries. */
export const NotABot: Story = {
    args: { author: ANN },
    decorators: [
        (Story) => (
            <>
                <Story />
                <ChatActions
                    author={BOT}
                    chatId="c"
                    messageId="other"
                    payload={{ actions: [callback('Known', 'k')] }}
                />
            </>
        ),
    ],
    play: async ({ canvas }) => {
        // Both are looked up at once: the bot's shows, Ann's doesn't.
        await canvas.findByRole('button', { name: 'Known' }, WAIT);
        await expect(
            canvas.queryByRole('button', { name: 'Approve' }),
        ).toBeNull();
    },
};
