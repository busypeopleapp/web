import type {
    WorkspacesApi,
    WorkspacesWorkspaceMemberOutput,
} from '@busypeople/server/client/api';
import { User, UserAvatar } from '@busypeople/ui/components/user';
import AuthContext, {
    type User as AuthUser,
} from '@busypeople/ui/hooks/auth/context';
import authDefault from '@busypeople/ui/hooks/auth/default';
import {
    eraseMember,
    refreshMember,
    refreshMembers,
    updateMember,
} from '@busypeople/ui/hooks/members/use-member';
import WorkspaceSettingsContext from '@busypeople/ui/hooks/workspace-settings/context';
import workspaceSettingsDefault from '@busypeople/ui/hooks/workspace-settings/default';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';

function makeApi(
    handler: (
        workspaceId: string,
        userId: string,
    ) => Promise<{ data: WorkspacesWorkspaceMemberOutput }>,
): WorkspacesApi {
    return {
        workspacesMembersBatchGet: async (
            workspaceId: string,
            userIds?: string[],
        ) => {
            const list = await Promise.all(
                (userIds ?? []).map(
                    async (userId) => (await handler(workspaceId, userId)).data,
                ),
            );
            return { data: { list } };
        },
    } as unknown as WorkspacesApi;
}

function makeMember(
    overrides: Partial<WorkspacesWorkspaceMemberOutput> = {},
): WorkspacesWorkspaceMemberOutput {
    return {
        account: 'active',
        email: 'alice@example.com',
        is_admin: false,
        kind: 'person',
        picture: null,
        position: null,
        removed: false,
        since: '2026-01-01T00:00:00Z',
        time_zone: null,
        user_id: 'user-1',
        ...overrides,
    };
}

const meta: Meta<typeof User> = {
    component: User,
    tags: ['autodocs'],
    title: 'UI/User',
};

export default meta;
type Story = StoryObj<typeof User>;

// `<User>` batches lookups behind a shared module-level cache keyed by
// `workspaceId|userId`, flushed on an interval. Each story therefore uses a
// distinct workspace/user pair so a resolved entry from one story never bleeds
// into the next, and waits past the flush interval before asserting.
const WAIT = { timeout: 3000 };

export const ResolvedFullName: Story = {
    args: {
        api: makeApi((_, userId) =>
            Promise.resolve({
                data: makeMember({
                    first_name: 'Alice',
                    last_name: 'Doe',
                    user_id: userId,
                }),
            }),
        ),
        id: 'user-full',
        workspaceId: 'workspace-full',
    },
    play: async function ({ canvas }) {
        await waitFor(() => {
            expect(canvas.getByText('Alice Doe')).toBeInTheDocument();
        }, WAIT);
    },
};

export const ResolvedNickname: Story = {
    args: {
        api: makeApi((_, userId) =>
            Promise.resolve({
                data: makeMember({
                    first_name: 'Alice',
                    last_name: 'Doe',
                    nickname: 'al',
                    user_id: userId,
                }),
            }),
        ),
        id: 'user-nick',
        workspaceId: 'workspace-nick',
    },
    play: async function ({ canvas }) {
        await waitFor(() => {
            expect(canvas.getByText('al')).toBeInTheDocument();
        }, WAIT);
    },
};

export const ResolvedFallbackToEmail: Story = {
    args: {
        api: makeApi((_, userId) =>
            Promise.resolve({
                data: makeMember({
                    email: 'no-name@example.com',
                    user_id: userId,
                }),
            }),
        ),
        id: 'user-email',
        workspaceId: 'workspace-email',
    },
    play: async function ({ canvas }) {
        await waitFor(() => {
            expect(canvas.getByText('no-name@example.com')).toBeInTheDocument();
        }, WAIT);
    },
};

export const Loading: Story = {
    args: {
        api: makeApi(() => new Promise(() => {})),
        id: 'user-loading',
        workspaceId: 'workspace-loading',
    },
    play: async function ({ canvasElement }) {
        await waitFor(() => {
            expect(
                canvasElement.querySelector('[data-slot="user-loading"]'),
            ).not.toBeNull();
        }, WAIT);
    },
};

export const Unknown: Story = {
    args: {
        api: makeApi(() => Promise.reject(new Error('not found'))),
        id: 'user-unknown',
        workspaceId: 'workspace-unknown',
    },
    play: async function ({ canvas, canvasElement }) {
        await waitFor(() => {
            expect(canvas.getByText('Unknown user')).toBeInTheDocument();
        }, WAIT);
        const el = canvasElement.querySelector('[data-slot="user-unknown"]');

        await expect(el).not.toBeNull();
        await expect(el).toHaveClass('text-destructive/80');
    },
};

/** `<UserAvatar>` shows the member's initials, labelled with their name. */
export const AvatarInitials: Story = {
    args: {
        api: makeApi((_, userId) =>
            Promise.resolve({
                data: makeMember({
                    first_name: 'Alice',
                    last_name: 'Doe',
                    nickname: 'al',
                    user_id: userId,
                }),
            }),
        ),
        id: 'user-avatar',
        workspaceId: 'workspace-avatar',
    },
    play: async function ({ canvas }) {
        await waitFor(() => {
            // Named by its display name (the nickname here), initials from
            // the full name.
            const avatar = canvas.getByRole('img', { name: 'al' });
            expect(avatar).toHaveTextContent('AD');
            // No tooltip: its hover card says who it is.
            expect(avatar.getAttribute('title') ?? '').toBe('');
        }, WAIT);
    },
    render: (args) => <UserAvatar {...args} />,
};

/** `<UserAvatar>` for an unknown member shows "?". */
export const AvatarUnknown: Story = {
    args: {
        api: makeApi(() => Promise.reject(new Error('not found'))),
        id: 'user-avatar-unknown',
        workspaceId: 'workspace-avatar-unknown',
    },
    play: async function ({ canvas }) {
        await waitFor(() => {
            expect(
                canvas.getByRole('img', { name: 'Unknown user' }),
            ).toHaveTextContent('?');
        }, WAIT);
    },
    render: (args) => <UserAvatar {...args} />,
};

/**
 * A member removed from the workspace: "Deleted user", muted, without
 * their name or details.
 */
export const Deleted: Story = {
    args: {
        api: makeApi((_, userId) =>
            Promise.resolve({
                data: makeMember({
                    first_name: 'Alice',
                    last_name: 'Doe',
                    removed: true,
                    user_id: userId,
                }),
            }),
        ),
        id: 'user-deleted',
        workspaceId: 'workspace-deleted',
    },
    play: async function ({ canvas, canvasElement }) {
        await waitFor(() => {
            expect(canvas.getByText('Deleted user')).toHaveAttribute(
                'data-slot',
                'user-deleted',
            );
        }, WAIT);
        await expect(canvasElement).not.toHaveTextContent('Alice');
    },
};

/** No lookup at all: the batch is never asked. */
const neverAsked = {
    workspacesMembersBatchGet: () => {
        throw new Error('looked up');
    },
} as unknown as WorkspacesApi;

/**
 * No id (cleared once the member's data was erased): "Former member",
 * muted, without details, and nothing looked up.
 */
export const FormerMember: Story = {
    args: {
        api: neverAsked,
        id: null,
        workspaceId: 'workspace-former',
    },
    play: async function ({ canvas }) {
        await expect(canvas.getByText('Former member')).toHaveAttribute(
            'data-slot',
            'user-former',
        );
    },
};

/**
 * An id the workspace no longer knows (left out of the batch's answer): a
 * former member, asked once, not again.
 */
export const FormerMemberUnknownId: Story = {
    args: {
        api: (() => {
            let calls = 0;
            return {
                get calls() {
                    return calls;
                },
                workspacesMembersBatchGet: () => {
                    calls += 1;
                    return Promise.resolve({ data: { list: [] } });
                },
            } as unknown as WorkspacesApi;
        })(),
        id: 'user-former-unknown',
        workspaceId: 'workspace-former-unknown',
    },
    play: async function ({ args, canvas }) {
        await waitFor(() => {
            expect(canvas.getByText('Former member')).toBeInTheDocument();
        }, WAIT);
        await expect((args.api as unknown as { calls: number }).calls).toBe(1);
        // No retry later on.
        await new Promise((resolve) => setTimeout(resolve, 1500));
        await expect((args.api as unknown as { calls: number }).calls).toBe(1);
    },
};

/**
 * A member shown, then erased (the `workspace.member_erased` frame): a
 * former member at once, their name gone.
 */
export const FormerMemberOnceErased: Story = {
    args: {
        api: makeApi((_, userId) =>
            Promise.resolve({
                data: makeMember({
                    first_name: 'Alice',
                    last_name: 'Doe',
                    user_id: userId,
                }),
            }),
        ),
        id: 'user-erased',
        workspaceId: 'workspace-erased',
    },
    play: async function ({ canvas, canvasElement }) {
        await waitFor(() => {
            expect(canvas.getByText('Alice Doe')).toBeInTheDocument();
        }, WAIT);
        eraseMember('workspace-erased', 'user-erased');
        await waitFor(() => {
            expect(canvas.getByText('Former member')).toBeInTheDocument();
        });
        await expect(canvasElement).not.toHaveTextContent('Alice');
    },
};

/** `<UserAvatar>` for a former member: a blank "Former member" avatar. */
export const AvatarFormerMember: Story = {
    args: {
        api: neverAsked,
        id: null,
        workspaceId: 'workspace-avatar-former',
    },
    play: async function ({ canvas }) {
        const avatar = canvas.getByRole('img', { name: 'Former member' });
        await expect(avatar).toHaveAttribute('title', 'Former member');
    },
    render: (args) => <UserAvatar {...args} />,
};

/** `<UserAvatar>` for a removed member: a blank "Deleted user" avatar. */
export const AvatarDeleted: Story = {
    args: {
        api: makeApi((_, userId) =>
            Promise.resolve({
                data: makeMember({
                    first_name: 'Alice',
                    last_name: 'Doe',
                    removed: true,
                    user_id: userId,
                }),
            }),
        ),
        id: 'user-avatar-deleted',
        workspaceId: 'workspace-avatar-deleted',
    },
    play: async function ({ canvas }) {
        await waitFor(() => {
            const avatar = canvas.getByRole('img', { name: 'Deleted user' });
            expect(avatar).toHaveTextContent('?');
            expect(avatar).toHaveAttribute('title', 'Deleted user');
        }, WAIT);
    },
    render: (args) => <UserAvatar {...args} />,
};

/** The card of someone else: a button opens the direct chat with them. */
export const CardSendsAMessage: Story = {
    args: {
        api: makeApi((_, userId) =>
            Promise.resolve({
                data: makeMember({ first_name: 'Bob', user_id: userId }),
            }),
        ),
        id: 'user-message',
        workspaceId: 'workspace-message',
    },
    decorators: [
        (Story) => (
            <AuthContext.Provider
                value={{
                    ...authDefault,
                    ready: true,
                    user: { id: 'me' } as AuthUser,
                }}
            >
                <Story />
            </AuthContext.Provider>
        ),
    ],
    play: async function ({ canvas, canvasElement }) {
        const name = await canvas.findByText('Bob', undefined, WAIT);
        await userEvent.hover(name);
        const link = await within(canvasElement.ownerDocument.body).findByRole(
            'link',
            { name: 'Send a message' },
        );
        await expect(link).toHaveAttribute('href', '/chats/with/user-message');
    },
};

/** An integration's bot, as a member gives it. */
function makeBot(
    userId: string,
    bot: Partial<NonNullable<WorkspacesWorkspaceMemberOutput['bot']>> = {},
    overrides: Partial<WorkspacesWorkspaceMemberOutput> = {},
): WorkspacesWorkspaceMemberOutput {
    return makeMember({
        bot: {
            added_at: '2026-12-01T00:00:00Z',
            added_by: null,
            can_join_calls: false,
            can_message: true,
            description: 'Links merge requests to tasks.',
            direct_chats_read_only: false,
            documentation_url: '',
            handle: 'gitlab',
            homepage_url: 'https://gitlab.example.com',
            integration: 'integration-1',
            logo_url: null,
            mentionable: true,
            privacy_url: '',
            publisher: null,
            removed: false,
            summary: '',
            support: null,
            terms_url: '',
            ...bot,
        },
        email: '',
        first_name: 'GitLab',
        kind: 'bot',
        user_id: userId,
        ...overrides,
    });
}

/** A bot: its name with the bot badge, a person of the same name apart. */
export const BotHasItsBadge: Story = {
    args: {
        api: makeApi((_, userId) => Promise.resolve({ data: makeBot(userId) })),
        id: 'user-bot',
        workspaceId: 'workspace-bot',
    },
    play: async function ({ canvas, canvasElement }) {
        await waitFor(() => {
            expect(canvas.getByText('GitLab')).toBeInTheDocument();
        }, WAIT);
        await expect(
            canvasElement.querySelector('[data-slot="bot-badge"]'),
        ).toHaveTextContent('Bot');
    },
};

/**
 * A bot's card: its handle where a person's email is, what it does, and a
 * direct chat with it when it answers.
 */
export const BotCardSendsAMessage: Story = {
    args: {
        api: makeApi((_, userId) => Promise.resolve({ data: makeBot(userId) })),
        id: 'user-bot-card',
        workspaceId: 'workspace-bot-card',
    },
    decorators: CardSendsAMessage.decorators,
    play: async function ({ canvas, canvasElement }) {
        const name = await canvas.findByText('GitLab', undefined, WAIT);
        await userEvent.hover(name);
        const body = within(canvasElement.ownerDocument.body);
        const handle = await body.findByText('gitlab');
        await expect(
            handle.closest('[data-slot="user-card-handle"]'),
        ).not.toBeNull();
        await expect(
            body.getByText('Links merge requests to tasks.'),
        ).toBeInTheDocument();
        await expect(
            body.getByRole('link', { name: 'Send a message' }),
        ).toHaveAttribute('href', '/chats/with/user-bot-card');
        await expect(
            canvasElement.ownerDocument.querySelector(
                '[data-slot="user-card-email"]',
            ),
        ).toBeNull();
    },
};

/** A bot that wouldn't answer: no direct chat offered. */
export const BotCardSilent: Story = {
    args: {
        api: makeApi((_, userId) =>
            Promise.resolve({ data: makeBot(userId, { can_message: false }) }),
        ),
        id: 'user-bot-silent',
        workspaceId: 'workspace-bot-silent',
    },
    decorators: CardSendsAMessage.decorators,
    play: async function ({ canvas, canvasElement }) {
        const name = await canvas.findByText('GitLab', undefined, WAIT);
        await userEvent.hover(name);
        const body = within(canvasElement.ownerDocument.body);
        await body.findByText('Links merge requests to tasks.');
        await expect(
            body.queryByRole('link', { name: 'Send a message' }),
        ).toBeNull();
    },
};

/** A bot that only sends messages: none can be sent to it. */
export const BotCardOnlySends: Story = {
    args: {
        api: makeApi((_, userId) =>
            Promise.resolve({
                data: makeBot(userId, { direct_chats_read_only: true }),
            }),
        ),
        id: 'user-bot-only-sends',
        workspaceId: 'workspace-bot-only-sends',
    },
    decorators: CardSendsAMessage.decorators,
    play: BotCardSilent.play,
};

let botAnswers = false;

/**
 * A bot's integration changed (set up, new rights): the bot is read again,
 * and a direct chat with it offered.
 */
export const BotReadAgainWhenChanged: Story = {
    args: {
        api: makeApi((_, userId) =>
            Promise.resolve({
                data: makeBot(userId, { can_message: botAnswers }),
            }),
        ),
        id: 'user-bot-changed',
        workspaceId: 'workspace-bot-changed',
    },
    beforeEach: () => {
        botAnswers = false;
    },
    decorators: CardSendsAMessage.decorators,
    play: async function ({ canvas, canvasElement }) {
        const name = await canvas.findByText('GitLab', undefined, WAIT);
        await userEvent.hover(name);
        const body = within(canvasElement.ownerDocument.body);
        await body.findByText('Links merge requests to tasks.');
        await expect(
            body.queryByRole('link', { name: 'Send a message' }),
        ).toBeNull();
        botAnswers = true;
        updateMember('workspace-bot-changed', {
            bot: true,
            first_name: 'GitLab',
            position: null,
            user: 'user-bot-changed',
        });
        await expect(
            await body.findByRole('link', { name: 'Send a message' }, WAIT),
        ).toBeInTheDocument();
    },
};

/** A removed bot keeps its name, marked "Removed bot", not "Deleted user". */
export const BotRemoved: Story = {
    args: {
        api: makeApi((_, userId) =>
            Promise.resolve({
                data: makeBot(userId, { removed: true }, { removed: true }),
            }),
        ),
        id: 'user-bot-removed',
        workspaceId: 'workspace-bot-removed',
    },
    play: async function ({ canvas, canvasElement }) {
        await waitFor(() => {
            expect(canvas.getByText('GitLab')).toBeInTheDocument();
        }, WAIT);
        await expect(canvasElement).not.toHaveTextContent('Deleted user');
        await expect(
            canvasElement.querySelector('[data-slot="bot-badge"]'),
        ).toHaveTextContent('Removed bot');
    },
};

const answersBotBack: ((removed: boolean) => void)[] = [];

/**
 * A bot's integration removed, which no frame says, then added again while
 * the bot is still being read: the older answer isn't kept for the new one.
 */
export const BotBackWhileRead: Story = {
    args: {
        api: makeApi(
            (_, userId) =>
                new Promise((resolve) => {
                    answersBotBack.push((removed) =>
                        resolve({
                            data: makeBot(userId, { removed }, { removed }),
                        }),
                    );
                }),
        ),
        id: 'user-bot-back',
        workspaceId: 'workspace-bot-back',
    },
    beforeEach: () => {
        answersBotBack.length = 0;
    },
    play: async function ({ canvasElement }) {
        const badge = () =>
            canvasElement.querySelector('[data-slot="bot-badge"]');
        const asked = (count: number) =>
            waitFor(() => expect(answersBotBack).toHaveLength(count), WAIT);
        await asked(1);
        answersBotBack[0]!(false);
        await waitFor(() => expect(badge()).toHaveTextContent(/^Bot$/));

        refreshMember('workspace-bot-back', 'user-bot-back');
        await asked(2);
        // Added again before the answer, which still says it's removed.
        updateMember('workspace-bot-back', {
            bot: true,
            first_name: 'GitLab',
            position: null,
            user: 'user-bot-back',
        });
        answersBotBack[1]!(true);
        await asked(3);
        answersBotBack[2]!(false);
        await new Promise((resolve) => setTimeout(resolve, 50));
        await expect(badge()).toHaveTextContent(/^Bot$/);
    },
};

/** A bot's avatar: its logo on a rounded square, without presence. */
export const AvatarBot: Story = {
    args: {
        api: makeApi((_, userId) =>
            Promise.resolve({
                data: makeBot(userId, { logo_url: '/logo.png' }),
            }),
        ),
        id: 'user-avatar-bot',
        workspaceId: 'workspace-avatar-bot',
    },
    play: async function ({ canvas }) {
        await waitFor(() => {
            const avatar = canvas.getByRole('img', { name: 'GitLab' });
            expect(avatar).toHaveAttribute('data-bot');
            expect(avatar).toHaveClass('rounded-md');
        }, WAIT);
    },
    render: (args) => <UserAvatar presence {...args} />,
};

/** A nickname and a position: the card shows both, with the full name. */
export const CardShowsPosition: Story = {
    args: {
        api: makeApi((_, userId) =>
            Promise.resolve({
                data: makeMember({
                    first_name: 'Carol',
                    last_name: 'Shaw',
                    nickname: 'Caro',
                    position: ' Designer ',
                    user_id: userId,
                }),
            }),
        ),
        id: 'user-position',
        workspaceId: 'workspace-position',
    },
    play: async function ({ canvas, canvasElement }) {
        const name = await canvas.findByText('Caro', undefined, WAIT);
        await userEvent.hover(name);
        const body = within(canvasElement.ownerDocument.body);
        await waitFor(
            () =>
                expect(
                    body
                        .getByText('Designer')
                        .closest('[data-slot="user-card-position"]'),
                ).not.toBeNull(),
            WAIT,
        );
        // The nickname, the full name and the position, all three.
        const slot = (name: string) =>
            canvasElement.ownerDocument.body.querySelector(
                `[data-slot="user-card-${name}"]`,
            );
        await expect(slot('nickname')).toHaveTextContent('Caro');
        await expect(slot('full-name')).toHaveTextContent('Carol Shaw');
    },
};

/** A workspace without civilities nor nicknames: neither shown. */
export const CardWithoutCivilityNorNickname: Story = {
    args: {
        api: makeApi((_, userId) =>
            Promise.resolve({
                data: makeMember({
                    first_name: 'Dana',
                    last_name: 'Scully',
                    nickname: 'Dee',
                    title: 'Dr',
                    user_id: userId,
                }),
            }),
        ),
        id: 'user-naming',
        workspaceId: 'workspace-naming',
    },
    decorators: [
        (Story) => (
            <WorkspaceSettingsContext.Provider
                value={{
                    ...workspaceSettingsDefault,
                    members: { civility: false, nicknames: false },
                }}
            >
                <Story />
            </WorkspaceSettingsContext.Provider>
        ),
    ],
    play: async function ({ canvas, canvasElement }) {
        // Named without them, here and in the card.
        const name = await canvas.findByText('Dana Scully', undefined, WAIT);
        await userEvent.hover(name);
        const slot = (n: string) =>
            canvasElement.ownerDocument.body.querySelector(
                `[data-slot="user-card-${n}"]`,
            );
        await waitFor(() =>
            expect(slot('full-name')).toHaveTextContent('Dana Scully'),
        );
        await expect(slot('nickname')).toBeNull();
    },
};

/**
 * The picture clicked: the card's details fade out, the picture fades in
 * as large as the card; clicked again, the other way.
 */
export const CardZoomsOnThePicture: Story = {
    args: {
        api: makeApi((_, userId) =>
            Promise.resolve({
                data: makeMember({
                    first_name: 'Grace',
                    picture: { color: '#1f6f50', id: 'picture-zoom' },
                    user_id: userId,
                }),
            }),
        ),
        id: 'user-zoom',
        workspaceId: 'workspace-zoom',
    },
    play: async ({ canvas, canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        await userEvent.hover(
            await canvas.findByText('Grace', undefined, WAIT),
        );
        await userEvent.click(
            await body.findByRole('button', { name: 'See the picture' }),
        );
        const zoomed = canvasElement.ownerDocument.body.querySelector(
            '[data-slot="user-card-zoomed"]',
        )!;
        await expect(zoomed).toHaveClass('opacity-100');
        const details = zoomed.previousElementSibling!;
        await expect(details).toHaveClass('opacity-0');
        await userEvent.click(
            body.getByRole('button', { name: 'Back to the details' }),
        );
        await expect(zoomed).toHaveClass('opacity-0');
        await expect(details).not.toHaveClass('opacity-0');
    },
};

/** Your own card: said to be you, no time zone, no message to yourself. */
export const OwnCardWithoutMessage: Story = {
    args: {
        api: makeApi((_, userId) =>
            Promise.resolve({
                data: makeMember({
                    first_name: 'Me',
                    // Set, but not shown on their own card.
                    time_zone: 'Asia/Tokyo',
                    user_id: userId,
                }),
            }),
        ),
        id: 'me',
        workspaceId: 'workspace-own',
    },
    decorators: [
        (Story) => (
            <AuthContext.Provider
                value={{
                    ...authDefault,
                    ready: true,
                    user: { id: 'me' } as AuthUser,
                }}
            >
                <Story />
            </AuthContext.Provider>
        ),
    ],
    play: async function ({ canvas, canvasElement }) {
        const name = await canvas.findByText('Me', undefined, WAIT);
        await userEvent.hover(name);
        const body = within(canvasElement.ownerDocument.body);
        await body.findByText(/Member since/);
        await expect(
            body.queryByRole('link', { name: 'Send a message' }),
        ).toBeNull();
        // Said to be them, without their time against their own.
        await expect(body.getByText('This is you')).toBeInTheDocument();
        await expect(
            canvasElement.ownerDocument.body.querySelector(
                '[data-slot="member-local-time"]',
            ),
        ).toBeNull();
    },
};

/**
 * Invited, never signed in: said, without a message to send them (they
 * have no keys yet) nor a slot to plan.
 */
export const PendingMemberCard: Story = {
    args: {
        api: makeApi((_, userId) =>
            Promise.resolve({
                data: makeMember({
                    account: 'pending',
                    first_name: 'Dolores',
                    user_id: userId,
                }),
            }),
        ),
        id: 'user-pending',
        workspaceId: 'workspace-pending',
    },
    decorators: [
        (Story) => (
            <AuthContext.Provider
                value={{
                    ...authDefault,
                    ready: true,
                    user: { id: 'me' } as AuthUser,
                }}
            >
                <Story />
            </AuthContext.Provider>
        ),
    ],
    play: async function ({ canvas, canvasElement }) {
        await userEvent.hover(
            await canvas.findByText('Dolores', undefined, WAIT),
        );
        const body = within(canvasElement.ownerDocument.body);
        await expect(
            await body.findByText('Invited, hasn’t signed in yet'),
        ).toBeInTheDocument();
        await expect(
            body.queryByRole('link', { name: 'Send a message' }),
        ).toBeNull();
        await expect(
            canvasElement.ownerDocument.body.querySelector(
                '[data-slot="member-free-slot"]',
            ),
        ).toBeNull();
    },
};

let readAgain: 'fails' | 'gone' | 'renamed' | null = null;

/**
 * Changes of the members were missed: read again, the name staying
 * meanwhile, and when that fails. Left out of the answer: a former member.
 */
export const ReadAgainWhenMissed: Story = {
    args: {
        api: {
            workspacesMembersBatchGet: async (
                _: string,
                ids: string[] = [],
            ) => {
                if (readAgain === 'fails') throw new Error('offline');
                return {
                    data: {
                        list:
                            readAgain === 'gone'
                                ? []
                                : ids.map((user_id) =>
                                      makeMember({
                                          first_name: readAgain
                                              ? 'Alicia'
                                              : 'Alice',
                                          last_name: 'Doe',
                                          user_id,
                                      }),
                                  ),
                    },
                };
            },
        } as unknown as WorkspacesApi,
        id: 'user-missed',
        workspaceId: 'workspace-missed',
    },
    beforeEach: () => {
        readAgain = null;
    },
    play: async ({ canvas }) => {
        await waitFor(
            () => expect(canvas.getByText('Alice Doe')).toBeInTheDocument(),
            WAIT,
        );
        readAgain = 'fails';
        refreshMembers('workspace-missed');
        await new Promise((resolve) => setTimeout(resolve, 1_200));
        await expect(canvas.getByText('Alice Doe')).toBeInTheDocument();
        readAgain = 'renamed';
        refreshMembers('workspace-missed');
        await waitFor(
            () => expect(canvas.getByText('Alicia Doe')).toBeInTheDocument(),
            WAIT,
        );
        readAgain = 'gone';
        refreshMembers('workspace-missed');
        await waitFor(
            () => expect(canvas.getByText('Former member')).toBeInTheDocument(),
            WAIT,
        );
    },
};
