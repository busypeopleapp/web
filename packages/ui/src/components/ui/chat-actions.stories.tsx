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
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';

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

const later = (ms: number) => new Date(Date.now() + ms).toISOString();

/** An error as the server answers it. */
const refusal = (type: string, message: string) => ({
    response: { data: { message, type }, status: 409 },
});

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
        // It works again: only `once` ones don't.
        const again = canvas.getByRole('button', { name: 'Approve' });
        await expect(again).not.toHaveAttribute('aria-disabled');
        again.focus();
        await userEvent.keyboard('{Enter}');
        await waitFor(() => expect(use).toHaveBeenCalledTimes(2));
    },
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

/** Refused: the server's reason, and the button can be tried again. */
export const Refused: Story = {
    play: async ({ canvas }) => {
        use.mockRejectedValueOnce(
            refusal('Conflict', 'this bot does not answer right now'),
        );
        await userEvent.click(
            await canvas.findByRole('button', { name: 'Approve' }, WAIT),
        );
        await expect(await canvas.findByRole('alert')).toHaveTextContent(
            'this bot does not answer right now',
        );
        await userEvent.click(canvas.getByRole('button', { name: 'Approve' }));
        await waitFor(() => expect(canvas.queryByRole('alert')).toBeNull());
        await expect(use).toHaveBeenCalledTimes(2);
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
                callback('Approve', 'approve', { style: 'primary' }),
                action('Report', { type: 'url', url: 'https://example.com' }),
            ],
        },
    },
    play: async ({ canvas }) => {
        await expect(
            await canvas.findByRole('button', { name: 'Approve' }, WAIT),
        ).toBeDisabled();
        await expect(
            canvas.getByRole('button', { name: 'Report' }),
        ).toBeDisabled();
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
                    { style: 'info' },
                ),
                callback('Refuse', 'c', { style: 'danger' }),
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
