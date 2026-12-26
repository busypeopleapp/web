import type {
    ProjectsApi,
    WorkspacesApi,
    WorkspacesWorkspaceMemberOutput as Member,
} from '@busypeople/server/client/api';
import { InviteBot } from '@busypeople/ui/components/invite-bot';
import APIContext from '@busypeople/ui/hooks/api/context';
import apiDefault from '@busypeople/ui/hooks/api/default';
import WorkspaceContext, {
    type Workspace,
} from '@busypeople/ui/hooks/workspace/context';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, screen, userEvent, waitFor, within } from 'storybook/test';

const MINUTES = '01a2b296-2ab5-777f-9890-61b12257ae01';
const COACH = '01a2b296-2ab5-777f-9890-61b12257ae02';
const PROJECT = '01a2b296-2ab5-777f-9890-61b12257ae03';

const bot = (user_id: string, name: string, can_join_calls = true) =>
    ({
        bot: {
            can_join_calls,
            handle: name.toLowerCase(),
            summary: `${name} writes a summary of your calls.`,
        },
        email: '',
        first_name: name,
        kind: 'bot',
        user_id,
    }) as unknown as Member;

const members = fn();
const projects = fn();

const refusal = (type: string) =>
    Object.assign(new Error(type), {
        isAxiosError: true,
        response: { data: { message: 'raw', type }, status: 409 },
    });

const meta: Meta<typeof InviteBot> = {
    args: { onInvite: fn(() => Promise.resolve()) },
    beforeEach: () => {
        members.mockReset().mockResolvedValue({
            data: { list: [bot(MINUTES, 'Minutes'), bot(COACH, 'Coach')] },
        });
        projects.mockReset().mockResolvedValue({
            data: { list: [{ id: PROJECT, name: 'Website' }] },
        });
    },
    component: InviteBot,
    decorators: [
        (Story) => (
            <APIContext.Provider
                value={{
                    ...apiDefault,
                    projects: {
                        projectsMyGet: projects,
                    } as unknown as ProjectsApi,
                    ready: true,
                    workspaces: {
                        workspacesMembersGet: members,
                    } as unknown as WorkspacesApi,
                }}
            >
                <WorkspaceContext.Provider
                    value={{
                        ready: true,
                        workspace: { id: 'w1' } as Workspace,
                    }}
                >
                    <div style={{ height: 460, paddingTop: 420 }}>
                        <Story />
                    </div>
                </WorkspaceContext.Provider>
            </APIContext.Provider>
        ),
    ],
    title: 'UI/InviteBot',
};

export default meta;
type Story = StoryObj<typeof InviteBot>;

const openForm = async () => {
    await userEvent.click(screen.getByRole('button', { name: 'Invite a bot' }));
    return within(await screen.findByRole('dialog'));
};
const pick = async (form: ReturnType<typeof within>, name: string) => {
    await userEvent.click(await form.findByRole('combobox', { name: /Bot/ }));
    await userEvent.click(await screen.findByRole('option', { name }));
};

/** The bot and the project, sent; the form closes. */
export const Invite: Story = {
    play: async ({ args }) => {
        const form = await openForm();
        await pick(form, 'Minutes');
        await waitFor(() =>
            expect(
                form.getByText('Minutes writes a summary of your calls.'),
            ).toBeVisible(),
        );
        // Asked for the bots that can join calls only.
        const asked = members.mock.lastCall as unknown[];
        await expect(asked.slice(10, 12)).toEqual(['bot', true]);
        await userEvent.click(
            await form.findByRole('button', { name: /Project \(optional\)/ }),
        );
        await userEvent.click(
            await screen.findByRole('option', { name: 'Website' }),
        );
        await userEvent.click(
            await form.findByRole('button', { name: 'Invite' }),
        );
        await waitFor(() =>
            expect(args.onInvite).toHaveBeenCalledWith('Minutes', {
                bot: MINUTES,
                project: PROJECT,
            }),
        );
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    },
};

/** The only bot there is: picked already; no project. */
export const OnlyOne: Story = {
    beforeEach: () => {
        members.mockResolvedValue({
            data: {
                // One that can't join calls: not offered (older servers).
                list: [bot(MINUTES, 'Minutes'), bot(COACH, 'Coach', false)],
            },
        });
        projects.mockResolvedValue({ data: { list: [] } });
    },
    play: async ({ args }) => {
        const form = await openForm();
        await expect(
            await form.findByRole('combobox', { name: /Bot/ }),
        ).toHaveTextContent('Minutes');
        await userEvent.click(
            await form.findByRole('button', { name: 'Invite' }),
        );
        await waitFor(() =>
            expect(args.onInvite).toHaveBeenCalledWith('Minutes', {
                bot: MINUTES,
                project: null,
            }),
        );
    },
};

/** A refusal is said on the form, which stays. */
export const AlreadyOne: Story = {
    args: {
        onInvite: fn(() => Promise.reject(refusal('BotAlreadyInCall'))),
    },
    play: async () => {
        const form = await openForm();
        await pick(form, 'Coach');
        await userEvent.click(
            await form.findByRole('button', { name: 'Invite' }),
        );
        await waitFor(() =>
            expect(
                form.getByText(
                    'This call has a bot already. Remove it to invite another one.',
                ),
            ).toBeVisible(),
        );
    },
};

/** No bot can join calls: said, and who can change that. */
export const NoBot: Story = {
    beforeEach: () => {
        members.mockResolvedValue({ data: { list: [] } });
    },
    play: async () => {
        const form = await openForm();
        await waitFor(() =>
            expect(
                form.getByText(/^No bot of this workspace can join calls/),
            ).toBeVisible(),
        );
    },
};

/** The bots couldn't be read. */
export const Failed: Story = {
    beforeEach: () => {
        members.mockRejectedValue(new Error('down'));
    },
    play: async () => {
        const form = await openForm();
        await waitFor(() =>
            expect(
                form.getByText('The bots could not be loaded.'),
            ).toBeVisible(),
        );
    },
};
