import * as React from 'react';

import MemoryStorage from '@busypeople/lib/storage/MemoryStorage';
import Storage from '@busypeople/lib/storage/Storage';
import type {
    WorkspacesApi,
    WorkspacesWorkspaceMemberOutput,
} from '@busypeople/server/client/api';
import { ChatComposer } from '@busypeople/ui/components/chat-composer';
import APIContext from '@busypeople/ui/hooks/api/context';
import apiDefault from '@busypeople/ui/hooks/api/default';
import StorageContext from '@busypeople/ui/hooks/storage/context';
import WorkspaceContext, {
    type Workspace,
} from '@busypeople/ui/hooks/workspace/context';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';

const ANN = '0190a0e0-0000-7000-8000-00000000000a';

const ann: WorkspacesWorkspaceMemberOutput = {
    account: 'active',
    email: 'ann@example.com',
    first_name: 'Ann',
    is_admin: false,
    kind: 'person',
    last_name: 'Lee',
    picture: null,
    position: null,
    removed: false,
    since: '2026-01-01T00:00:00Z',
    time_zone: null,
    user_id: ANN,
};

const withMembers = (Story: React.ComponentType) => (
    <APIContext.Provider
        value={{
            ...apiDefault,
            workspaces: {
                workspacesMembersGet: () =>
                    Promise.resolve({ data: { list: [ann] } }),
            } as unknown as WorkspacesApi,
        }}
    >
        <WorkspaceContext.Provider
            value={{ ready: true, workspace: { id: 'w' } as Workspace }}
        >
            <div style={{ paddingTop: 160 }}>
                <Story />
            </div>
        </WorkspaceContext.Provider>
    </APIContext.Provider>
);

const meta: Meta<typeof ChatComposer> = {
    args: {
        everyone: true,
        maxLength: 4000,
        onEditLast: fn(),
        onSubmit: fn(),
        onTyping: fn(),
        placeholder: 'Write a message…',
        submitLabel: 'Send',
    },
    component: ChatComposer,
    decorators: [withMembers],
    title: 'UI/ChatComposer',
};

export default meta;
type Story = StoryObj<typeof ChatComposer>;

/**
 * A bot that stops answering: nothing in the box can be used, what was
 * typed stays, to send once it answers again.
 */
export const Disabled: Story = {
    args: {
        attachments: {
            busy: false,
            onAdd: fn(),
            onRemove: fn(),
            ready: 0,
            uploads: [],
        },
        onVoice: fn(),
        tools: <button type="button">More</button>,
    },
    play: async ({ args, canvas, canvasElement }) => {
        const box = canvas.getByRole('textbox', { name: 'Write a message…' });
        await userEvent.type(box, 'Hello');
        await userEvent.click(canvas.getByRole('button', { name: 'Stop' }));
        await expect(box).toBeDisabled();
        await expect(box).toHaveValue('Hello');
        for (const name of ['More', 'Add an emoji', 'Send']) {
            await expect(canvas.getByRole('button', { name })).toBeDisabled();
        }
        // Files dropped on it: not added, nor opened by the browser.
        const files = new DataTransfer();
        files.items.add(new File(['a'], 'a.txt'));
        const drop = new DragEvent('drop', {
            bubbles: true,
            cancelable: true,
            dataTransfer: files,
        });
        canvasElement
            .querySelector('[data-slot="chat-composer"]')!
            .dispatchEvent(drop);
        await expect(drop.defaultPrevented).toBe(true);
        await expect(args.attachments!.onAdd).not.toHaveBeenCalled();
        await userEvent.click(canvas.getByRole('button', { name: 'Start' }));
        await expect(box).toBeEnabled();
        await userEvent.type(box, '{Enter}');
        await expect(args.onSubmit).toHaveBeenCalledWith('Hello');
    },
    render: function Render(args) {
        const [disabled, setDisabled] = React.useState(false);
        return (
            <>
                <ChatComposer {...args} disabled={disabled} />
                <button type="button" onClick={() => setDisabled((d) => !d)}>
                    {disabled ? 'Start' : 'Stop'}
                </button>
            </>
        );
    },
};

/** Enter sends and empties the box; Shift+Enter starts a new line. */
export const EnterSends: Story = {
    play: async ({ args, canvas }) => {
        const box = canvas.getByRole('textbox', { name: 'Write a message…' });
        await userEvent.type(box, 'Hello{Shift>}{Enter}{/Shift}world');
        await expect(box).toHaveValue('Hello\nworld');
        await expect(args.onTyping).toHaveBeenCalled();
        await userEvent.keyboard('{Enter}');
        await expect(args.onSubmit).toHaveBeenCalledWith('Hello\nworld');
        await expect(box).toHaveValue('');
        // Nothing to send: Enter does nothing.
        await userEvent.keyboard('{Enter}');
        await expect(args.onSubmit).toHaveBeenCalledTimes(1);
    },
};

/** `@` offers people; a picked one is sent as `<@id>`. */
export const Mentions: Story = {
    play: async ({ args, canvas, canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        const box = canvas.getByRole('textbox', { name: 'Write a message…' });
        await userEvent.type(box, 'Hi @ann');
        const option = await body.findByRole('option', { name: /@Ann Lee/ });
        // It fades in.
        await waitFor(() => expect(option).toBeVisible());
        await userEvent.keyboard('{Enter}');
        await expect(box).toHaveValue('Hi @Ann Lee ');
        await userEvent.type(box, 'and @he');
        await userEvent.click(
            await body.findByRole('option', { name: /@here/ }),
        );
        await expect(box).toHaveValue('Hi @Ann Lee and @here ');
        await userEvent.keyboard('{Enter}');
        await expect(args.onSubmit).toHaveBeenCalledWith(
            `Hi <@${ANN}> and @here`,
        );
    },
};

const GITLAB = '0190a0e0-0000-7000-8000-00000000000b';

/** An integration's bot, mentionable or not. */
const bot = (
    id: string,
    name: string,
    handle: string,
    mentionable: boolean,
): WorkspacesWorkspaceMemberOutput => ({
    ...ann,
    bot: {
        added_at: '2026-12-01T00:00:00Z',
        added_by: null,
        can_join_calls: false,
        can_message: true,
        description: '',
        direct_chats_read_only: false,
        documentation_url: '',
        handle,
        homepage_url: '',
        integration: `integration-${handle}`,
        logo_url: null,
        mentionable,
        privacy_url: '',
        publisher: null,
        removed: false,
        summary: '',
        support: null,
        terms_url: '',
    },
    email: '',
    first_name: name,
    kind: 'bot',
    last_name: '',
    user_id: id,
});

/**
 * `@` offers a bot that answers, by its handle, with its badge; one that
 * wouldn't answer isn't offered. A picked bot is sent as `<@id>`.
 */
export const MentionsBots: Story = {
    decorators: [
        (Story) => (
            <APIContext.Provider
                value={{
                    ...apiDefault,
                    workspaces: {
                        workspacesMembersGet: () =>
                            Promise.resolve({
                                data: {
                                    list: [
                                        bot(GITLAB, 'GitLab', 'gitlab', true),
                                        bot(
                                            '0190a0e0-0000-7000-8000-00000000000c',
                                            'Gitea',
                                            'gitea',
                                            false,
                                        ),
                                    ],
                                },
                            }),
                    } as unknown as WorkspacesApi,
                }}
            >
                <Story />
            </APIContext.Provider>
        ),
    ],
    play: async ({ args, canvas, canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        const box = canvas.getByRole('textbox', { name: 'Write a message…' });
        await userEvent.type(box, 'Hi @git');
        const option = await body.findByRole('option', { name: /@GitLab/ });
        await waitFor(() => expect(option).toBeVisible());
        await expect(option).toHaveTextContent('@gitlab');
        await expect(
            option.querySelector('[data-slot="bot-badge"]'),
        ).not.toBeNull();
        await expect(body.queryByRole('option', { name: /Gitea/ })).toBeNull();
        await userEvent.keyboard('{Enter}');
        await userEvent.keyboard('{Enter}');
        await expect(args.onSubmit).toHaveBeenCalledWith(`Hi <@${GITLAB}>`);
    },
};

/**
 * `/` at the start offers the commands matching what's typed; a picked one
 * goes in the box, a space after, to go on with.
 */
export const Commands: Story = {
    args: {
        commands: [
            {
                description: 'Sets a reminder',
                name: 'remindme',
                usage: '/remindme <what> <when>',
            },
            { description: 'Shrugs', name: 'shrug', usage: '/shrug' },
        ],
    },
    play: async ({ args, canvas, canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        const box = canvas.getByRole('textbox', { name: 'Write a message…' });
        await userEvent.type(box, '/');
        const list = await body.findByRole('listbox', { name: 'Commands' });
        await waitFor(() =>
            expect(within(list).getAllByRole('option')).toHaveLength(2),
        );
        await userEvent.type(box, 're');
        await waitFor(() =>
            expect(within(list).getAllByRole('option')).toHaveLength(1),
        );
        await expect(
            within(list).getByRole('option', { name: /Sets a reminder/ }),
        ).toBeVisible();
        await userEvent.keyboard('{Enter}');
        await expect(box).toHaveValue('/remindme ');
        // Not sent by picking it.
        await expect(args.onSubmit).not.toHaveBeenCalled();
        // Further in the message, `/` offers nothing.
        await userEvent.type(box, 'call Bob /');
        await expect(
            body.queryByRole('listbox', { name: 'Commands' }),
        ).toBeNull();
    },
};

const startCall = fn();

/** A chat action's command is done when picked, the box emptied. */
export const RunsACommand: Story = {
    args: {
        commands: [
            {
                description: 'Starts a call',
                name: 'call',
                run: startCall,
                usage: '/call',
            },
        ],
    },
    play: async ({ args, canvas, canvasElement }) => {
        startCall.mockClear();
        const body = within(canvasElement.ownerDocument.body);
        const box = canvas.getByRole('textbox', { name: 'Write a message…' });
        await userEvent.type(box, '/ca');
        await body.findByRole('listbox', { name: 'Commands' });
        await userEvent.keyboard('{Enter}');
        await waitFor(() => expect(startCall).toHaveBeenCalledOnce());
        await expect(box).toHaveValue('');
        await expect(args.onSubmit).not.toHaveBeenCalled();
    },
};

/** In a direct chat, no `@channel` nor `@here`. */
export const NoEveryoneInDirectChats: Story = {
    args: { everyone: false },
    play: async ({ canvas, canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        await userEvent.type(
            canvas.getByRole('textbox', { name: 'Write a message…' }),
            '@',
        );
        await expect(body.queryByRole('option')).toBeNull();
    },
};

/** Near the limit a counter shows; past it, sending is off. */
export const LengthLimit: Story = {
    args: { maxLength: 10 },
    play: async ({ args, canvas }) => {
        const box = canvas.getByRole('textbox', { name: 'Write a message…' });
        await userEvent.type(box, '123456789');
        await expect(canvas.getByText('9 / 10 characters')).toBeVisible();
        await userEvent.type(box, '01');
        await expect(
            canvas.getByRole('button', { name: 'Send' }),
        ).toBeDisabled();
        await userEvent.keyboard('{Enter}');
        await expect(args.onSubmit).not.toHaveBeenCalled();
    },
};

/** Up arrow in the empty box edits the last message; Escape cancels. */
export const Keys: Story = {
    args: { onCancel: fn() },
    play: async ({ args, canvas }) => {
        const box = canvas.getByRole('textbox', { name: 'Write a message…' });
        await userEvent.click(box);
        await userEvent.keyboard('{ArrowUp}');
        await expect(args.onEditLast).toHaveBeenCalled();
        await userEvent.keyboard('{Escape}');
        await expect(args.onCancel).toHaveBeenCalled();
    },
};

/** Saving an edit that fails keeps the text. */
export const KeepsTheTextOnFailure: Story = {
    args: {
        initial: { picks: [], text: 'Old text' },
        onSubmit: fn(() => Promise.reject(new Error('refused'))),
    },
    play: async ({ args, canvas }) => {
        const box = canvas.getByRole('textbox', { name: 'Write a message…' });
        await expect(box).toHaveValue('Old text');
        await userEvent.click(box);
        await userEvent.keyboard('{Enter}');
        await expect(args.onSubmit).toHaveBeenCalledWith('Old text');
        await waitFor(() => expect(box).toHaveValue('Old text'));
    },
};

/** `:` and two letters offer emoji; a full `:shortcode:` is sent as one. */
export const Emoji: Story = {
    play: async ({ args, canvas, canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        const box = canvas.getByRole('textbox', { name: 'Write a message…' });
        await userEvent.type(box, 'Bravo :tad');
        await userEvent.click(
            await body.findByRole(
                'option',
                { name: /party popper/ },
                { timeout: 5000 },
            ),
        );
        await expect(box).toHaveValue('Bravo 🎉 ');
        await userEvent.type(box, 'and :+1:{Enter}');
        await expect(args.onSubmit).toHaveBeenCalledWith('Bravo 🎉 and 👍');
    },
};

/** A quoted message shows above the box, with a × to drop it. */
export const Quote: Story = {
    args: {
        onQuoteCancel: fn(),
        quote: { author: 'Ann Lee', text: 'The original message' },
    },
    play: async ({ args, canvas }) => {
        await expect(canvas.getByText('The original message')).toBeVisible();
        await userEvent.click(
            canvas.getByRole('button', { name: 'Cancel the quote' }),
        );
        await expect(args.onQuoteCancel).toHaveBeenCalled();
    },
};

const upload = (status: 'ready' | 'uploading') => ({
    key: 'u1',
    mimeType: 'text/plain',
    name: 'notes.txt',
    progress: status === 'ready' ? 1 : 0.5,
    size: 10,
    status,
});

/** Files dropped on the box are added; a message may be files only. */
export const Files: Story = {
    args: {
        attachments: {
            busy: false,
            onAdd: fn(),
            onRemove: fn(),
            ready: 1,
            uploads: [upload('ready')],
        },
        onVoice: fn(() => Promise.resolve()),
    },
    play: async ({ args, canvas, canvasElement }) => {
        await expect(canvas.getByText('notes.txt')).toBeVisible();
        const box = canvasElement.querySelector<HTMLElement>(
            '[data-slot="chat-composer"]',
        )!;
        const dropped = new DataTransfer();
        dropped.items.add(new File(['x'], 'photo.png', { type: 'image/png' }));
        // A real drag event: the dropped files live on its DataTransfer.
        for (const type of ['dragover', 'drop']) {
            box.dispatchEvent(
                new DragEvent(type, {
                    bubbles: true,
                    cancelable: true,
                    dataTransfer: dropped,
                }),
            );
        }
        await expect(args.attachments!.onAdd).toHaveBeenCalledWith([
            expect.objectContaining({ name: 'photo.png' }),
        ]);
        // A file ready: sending without text, and no microphone then.
        await expect(
            canvas.queryByRole('button', { name: 'Record a voice message' }),
        ).toBeNull();
        await userEvent.click(canvas.getByRole('button', { name: 'Send' }));
        await expect(args.onSubmit).toHaveBeenCalledWith('');
        await userEvent.click(
            canvas.getByRole('button', { name: 'Remove notes.txt' }),
        );
        await expect(args.attachments!.onRemove).toHaveBeenCalledWith('u1');
    },
};

/** Sending waits for the uploads. */
export const Uploading: Story = {
    args: {
        attachments: {
            busy: true,
            onAdd: fn(),
            onRemove: fn(),
            ready: 0,
            uploads: [upload('uploading')],
        },
    },
    play: async ({ canvas }) => {
        await expect(canvas.getByText('Uploading… 50%')).toBeVisible();
        await userEvent.type(
            canvas.getByRole('textbox', { name: 'Write a message…' }),
            'Hi',
        );
        await expect(
            canvas.getByRole('button', { name: 'Send' }),
        ).toBeDisabled();
    },
};

/** An empty box offers to record a voice message. */
export const Voice: Story = {
    args: { onVoice: fn(() => Promise.resolve()) },
    play: async ({ canvas }) => {
        await expect(
            canvas.getByRole('button', { name: 'Record a voice message' }),
        ).toBeVisible();
        await userEvent.type(
            canvas.getByRole('textbox', { name: 'Write a message…' }),
            'Hi',
        );
        await expect(
            canvas.queryByRole('button', { name: 'Record a voice message' }),
        ).toBeNull();
    },
};

const draftStore = new Storage(new MemoryStorage());

/**
 * What's typed is kept as a draft: the box shown again (the user came back
 * to the chat) starts from it, mentions included, until it's sent.
 */
export const KeepsADraft: Story = {
    args: { draftKey: 'chat-draft:me:c1' },
    play: async ({ args, canvas, canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        const box = () =>
            canvas.getByRole('textbox', { name: 'Write a message…' });
        await userEvent.type(box(), 'Hi @ann');
        await userEvent.click(
            await body.findByRole('option', { name: /@Ann Lee/ }),
        );
        await userEvent.type(box(), 'see you');
        // Left, then back.
        await userEvent.click(canvas.getByRole('button', { name: 'Leave' }));
        await expect(canvas.queryByRole('textbox')).toBeNull();
        await userEvent.click(canvas.getByRole('button', { name: 'Back' }));
        await expect(box()).toHaveValue('Hi @Ann Lee see you');
        // Sent: the mention kept, the draft dropped.
        await userEvent.type(box(), '{Enter}');
        await expect(args.onSubmit).toHaveBeenCalledWith(
            `Hi <@${ANN}> see you`,
        );
        await expect(draftStore.get('chat-draft:me:c1')).toBeUndefined();
        await userEvent.click(canvas.getByRole('button', { name: 'Leave' }));
        await userEvent.click(canvas.getByRole('button', { name: 'Back' }));
        await expect(box()).toHaveValue('');
    },
    render: function Render(args) {
        const [shown, setShown] = React.useState(true);
        return (
            <StorageContext.Provider value={draftStore}>
                <button type="button" onClick={() => setShown(!shown)}>
                    {shown ? 'Leave' : 'Back'}
                </button>
                {shown && <ChatComposer {...args} />}
            </StorageContext.Provider>
        );
    },
};

/**
 * A read-only workspace: the note in place of the box, with no voice nor
 * file button.
 */
export const ReadOnlyWorkspace: Story = {
    args: { onVoice: fn(() => Promise.resolve()) },
    decorators: [
        (Story) => (
            <WorkspaceContext.Provider
                value={{
                    ready: true,
                    state: 'read_only',
                    workspace: { id: 'w' } as Workspace,
                }}
            >
                <Story />
            </WorkspaceContext.Provider>
        ),
    ],
    play: async ({ canvas, canvasElement }) => {
        await expect(
            canvas.getByText('This workspace is read-only.'),
        ).toBeVisible();
        await expect(canvas.queryByRole('textbox')).toBeNull();
        await expect(
            canvasElement.querySelector('[data-slot="read-only-note"]'),
        ).not.toBeNull();
        await expect(canvas.queryByRole('button')).toBeNull();
    },
};
