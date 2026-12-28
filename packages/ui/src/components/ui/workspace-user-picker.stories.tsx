import type {
    WorkspacesApi,
    WorkspacesWorkspaceMemberOutput,
} from '@busypeople/server/client/api';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '@busypeople/ui/components/dialog';
import { WorkspaceUserPicker } from '@busypeople/ui/components/workspace-user-picker';
import APIContext from '@busypeople/ui/hooks/api/context';
import apiDefault from '@busypeople/ui/hooks/api/default';
import { eraseMember } from '@busypeople/ui/hooks/members/use-member';
import WorkspaceContext, {
    type Workspace,
} from '@busypeople/ui/hooks/workspace/context';
import { cn } from '@busypeople/ui/lib/utils';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';

const LONG_EMAIL =
    'seed-19874-macjfc@seeduserdonotsendmail-legacyuser-centric-averyveryverylongdomain.com';

const longEmailMember: WorkspacesWorkspaceMemberOutput = {
    account: 'active',
    email: LONG_EMAIL,
    first_name: 'Juliana',
    is_admin: false,
    kind: 'person',
    last_name: 'Hudson',
    picture: null,
    position: null,
    removed: false,
    since: '2026-01-01T00:00:00Z',
    time_zone: null,
    user_id: '0190a0e0-0000-7000-8000-000000000001',
};

const meta: Meta<typeof WorkspaceUserPicker> = {
    args: {
        onPicked: fn(),
    },
    component: WorkspaceUserPicker,
    tags: ['autodocs'],
    title: 'UI/WorkspaceUserPicker',
};

export default meta;
type Story = StoryObj<typeof WorkspaceUserPicker>;

export const Default: Story = {
    play: async function ({ canvas }) {
        const input = canvas.getByPlaceholderText('Search workspace member...');

        await expect(input).toBeInTheDocument();
    },
};

export const Disabled: Story = {
    args: { disabled: true },
    play: async function ({ canvas }) {
        const input = canvas.getByPlaceholderText('Search workspace member...');

        await expect(input).toBeDisabled();
    },
};

export const NoDropdownBelowThreeChars: Story = {
    play: async function ({ canvas, canvasElement }) {
        const input = canvas.getByPlaceholderText('Search workspace member...');

        await userEvent.type(input, 'ab');

        await expect(
            canvasElement.ownerDocument.body.querySelector(
                '[data-slot="workspace-user-picker-dropdown"]',
            ),
        ).toBeNull();
    },
};

export const OpensDropdownAtThreeChars: Story = {
    play: async function ({ canvas, canvasElement }) {
        const input = canvas.getByPlaceholderText('Search workspace member...');

        await userEvent.type(input, 'abc');

        await waitFor(() => {
            expect(
                canvasElement.ownerDocument.body.querySelector(
                    '[data-slot="workspace-user-picker-dropdown"]',
                ),
            ).not.toBeNull();
        });

        // Without an API/workspace context the search resolves to the empty
        // state.
        await waitFor(() => {
            expect(
                canvasElement.ownerDocument.body.querySelector(
                    '[data-slot="workspace-user-picker-empty"]',
                ),
            ).not.toBeNull();
        });
    },
};

export const DropdownClosesWhenClearedBelowThreeChars: Story = {
    play: async function ({ canvas, canvasElement }) {
        const input = canvas.getByPlaceholderText('Search workspace member...');

        await userEvent.type(input, 'abc');
        await waitFor(() => {
            expect(
                canvasElement.ownerDocument.body.querySelector(
                    '[data-slot="workspace-user-picker-dropdown"]',
                ),
            ).not.toBeNull();
        });

        await userEvent.type(input, '{Backspace}');

        await waitFor(() => {
            expect(
                canvasElement.ownerDocument.body.querySelector(
                    '[data-slot="workspace-user-picker-dropdown"]',
                ),
            ).toBeNull();
        });
    },
};

export const WithProject: Story = {
    args: { project: 'my-project-id' },
    play: async function ({ canvas }) {
        const input = canvas.getByPlaceholderText('Search workspace member...');

        await expect(input).toBeInTheDocument();
    },
};

export const LongEmailDoesNotOverflow: Story = {
    decorators: [
        (Story) => (
            <APIContext.Provider
                value={{
                    ...apiDefault,
                    workspaces: {
                        workspacesMembersGet: () =>
                            Promise.resolve({
                                data: { list: [longEmailMember] },
                            }),
                    } as unknown as WorkspacesApi,
                }}
            >
                <WorkspaceContext.Provider
                    value={{
                        ready: true,
                        workspace: { id: 'workspace-id' } as Workspace,
                    }}
                >
                    {/* As narrow as the picker in the members page */}
                    <div className={cn('w-60')}>
                        <Story />
                    </div>
                </WorkspaceContext.Provider>
            </APIContext.Provider>
        ),
    ],
    play: async function ({ canvas, canvasElement }) {
        const input = canvas.getByPlaceholderText('Search workspace member...');

        await userEvent.type(input, 'jul');

        const email = await waitFor(() => {
            const el =
                canvasElement.ownerDocument.body.querySelector<HTMLElement>(
                    '[data-slot="workspace-user-picker-email"]',
                );
            expect(el).not.toBeNull();
            return el as HTMLElement;
        });
        const dropdown =
            canvasElement.ownerDocument.body.querySelector<HTMLElement>(
                '[data-slot="workspace-user-picker-dropdown"]',
            ) as HTMLElement;

        // The email is cut on one line instead of widening the dropdown.
        await expect(dropdown.scrollWidth).toBeLessThanOrEqual(
            dropdown.clientWidth,
        );
        await expect(email.scrollWidth).toBeGreaterThan(email.clientWidth);
        // The full email stays available on hover.
        await expect(email).toHaveAttribute('title', LONG_EMAIL);
    },
};

/** In a dialog, which scrolls: the dropdown isn't clipped by it. */
export const InADialog: Story = {
    decorators: [
        (Story) => (
            <APIContext.Provider
                value={{
                    ...apiDefault,
                    workspaces: {
                        workspacesMembersGet: () =>
                            Promise.resolve({
                                data: { list: [longEmailMember] },
                            }),
                    } as unknown as WorkspacesApi,
                }}
            >
                <WorkspaceContext.Provider
                    value={{
                        ready: true,
                        workspace: { id: 'workspace-id' } as Workspace,
                    }}
                >
                    <Dialog open>
                        <DialogContent>
                            <DialogHeader>
                                <DialogTitle>New message</DialogTitle>
                                <DialogDescription>
                                    Pick the person to write to.
                                </DialogDescription>
                            </DialogHeader>
                            <Story />
                        </DialogContent>
                    </Dialog>
                </WorkspaceContext.Provider>
            </APIContext.Provider>
        ),
    ],
    play: async function ({ args, canvasElement }) {
        const body = within(canvasElement.ownerDocument.body);
        const dialog = await body.findByRole('dialog');
        const input = within(dialog).getByPlaceholderText(
            'Search workspace member...',
        );

        await userEvent.type(input, 'jul');

        const item = await body.findByRole('button', {
            name: /Juliana Hudson/,
        });
        // Outside the dialog, so its scrolling doesn't clip it.
        await expect(dialog.contains(item)).toBe(false);
        await expect(item).toBeVisible();
        // The input keeps the focus while the dropdown is open.
        await expect(input).toHaveFocus();

        await userEvent.click(item);
        await expect(args.onPicked).toHaveBeenCalledWith(longEmailMember);
        await expect(input).toHaveValue('');
    },
};

export const CustomPlaceholder: Story = {
    args: { placeholder: 'Add a teammate...' },
    play: async function ({ canvas }) {
        const input = canvas.getByPlaceholderText('Add a teammate...');

        await expect(input).toBeInTheDocument();
    },
};

const ada: WorkspacesWorkspaceMemberOutput = {
    account: 'active',
    email: 'ada@example.com',
    first_name: 'Ada',
    is_admin: false,
    kind: 'person',
    last_name: 'Lovelace',
    picture: null,
    position: null,
    removed: false,
    since: '2026-01-01T00:00:00Z',
    time_zone: null,
    user_id: '0190a0e0-0000-7000-8000-00000000000a',
};
const alan: WorkspacesWorkspaceMemberOutput = {
    ...ada,
    email: 'alan@example.com',
    first_name: 'Alan',
    last_name: 'Turing',
    user_id: '0190a0e0-0000-7000-8000-00000000000b',
};
const searchMembers = fn(() =>
    Promise.resolve({ data: { list: [ada, alan] } }),
);

/** A member's position: after their names, searched too. */
export const ShowsPosition: Story = {
    decorators: [
        (Story) => (
            <APIContext.Provider
                value={{
                    ...apiDefault,
                    workspaces: {
                        workspacesMembersGet: () =>
                            Promise.resolve({
                                data: {
                                    list: [{ ...ada, position: 'Designer' }],
                                },
                            }),
                    } as unknown as WorkspacesApi,
                }}
            >
                <WorkspaceContext.Provider
                    value={{
                        ready: true,
                        workspace: { id: 'workspace-id' } as Workspace,
                    }}
                >
                    <Story />
                </WorkspaceContext.Provider>
            </APIContext.Provider>
        ),
    ],
    play: async function ({ canvas, canvasElement }) {
        const body = within(canvasElement.ownerDocument.body);
        await userEvent.type(
            canvas.getByPlaceholderText('Search workspace member...'),
            // Matches nothing shown, so no text is marked (split).
            'xyz',
        );

        await waitFor(() => {
            expect(body.getByText('Ada Lovelace')).toBeInTheDocument();
        });
        await expect(
            canvasElement.ownerDocument.body.querySelector(
                '[data-slot="workspace-user-picker-position"]',
            ),
        ).toHaveTextContent('Designer');
    },
};

/**
 * Members already in (a group here) or already picked aren't offered: the
 * server is asked to leave them out, and the picker leaves out any it
 * still gets.
 */
export const LeavesOutMembersAlreadyIn: Story = {
    args: { exclude: [alan.user_id], notIn: { group: 'group-1' } },
    decorators: [
        (Story) => (
            <APIContext.Provider
                value={{
                    ...apiDefault,
                    workspaces: {
                        workspacesMembersGet: searchMembers,
                    } as unknown as WorkspacesApi,
                }}
            >
                <WorkspaceContext.Provider
                    value={{
                        ready: true,
                        workspace: { id: 'workspace-id' } as Workspace,
                    }}
                >
                    <Story />
                </WorkspaceContext.Provider>
            </APIContext.Provider>
        ),
    ],
    play: async function ({ canvas, canvasElement }) {
        const body = within(canvasElement.ownerDocument.body);
        await userEvent.type(
            canvas.getByPlaceholderText('Search workspace member...'),
            'ala',
        );

        await waitFor(() => {
            expect(body.getByText('Ada Lovelace')).toBeInTheDocument();
        });
        await expect(body.queryByText('Alan Turing')).toBeNull();
        // The group, then the ids, as the route's parameters.
        await expect(searchMembers).toHaveBeenCalledWith(
            'workspace-id',
            'items=0-4',
            'ala',
            undefined,
            undefined,
            undefined,
            'group-1',
            undefined,
            undefined,
            undefined,
            undefined,
            undefined,
            [alan.user_id],
            expect.anything(),
        );
        await waitFor(() => {
            expect(body.getByText('Ada Lovelace')).toBeInTheDocument();
        });
    },
};

const searchProjectGroup = fn(() => Promise.resolve({ data: { list: [ada] } }));

/** A project group's members aren't offered to add to it again. */
export const LeavesOutProjectGroupMembers: Story = {
    args: { notIn: { projectGroup: 'project-group-1' } },
    decorators: [
        (Story) => (
            <APIContext.Provider
                value={{
                    ...apiDefault,
                    workspaces: {
                        workspacesMembersGet: searchProjectGroup,
                    } as unknown as WorkspacesApi,
                }}
            >
                <WorkspaceContext.Provider
                    value={{
                        ready: true,
                        workspace: { id: 'workspace-id' } as Workspace,
                    }}
                >
                    <Story />
                </WorkspaceContext.Provider>
            </APIContext.Provider>
        ),
    ],
    play: async function ({ canvas }) {
        await userEvent.type(
            canvas.getByPlaceholderText('Search workspace member...'),
            'ada',
        );
        await waitFor(() => expect(searchProjectGroup).toHaveBeenCalled());
        // After the group and the project: the project group.
        await expect(searchProjectGroup).toHaveBeenCalledWith(
            'workspace-id',
            'items=0-4',
            'ada',
            undefined,
            undefined,
            undefined,
            undefined,
            undefined,
            'project-group-1',
            undefined,
            undefined,
            undefined,
            undefined,
            expect.anything(),
        );
    },
};

/**
 * A member whose data is erased (the `workspace.member_erased` frame) is
 * no longer offered, at once.
 */
export const DropsAnErasedMember: Story = {
    decorators: [
        (Story) => (
            <APIContext.Provider
                value={{
                    ...apiDefault,
                    workspaces: {
                        workspacesMembersGet: () =>
                            Promise.resolve({ data: { list: [ada, alan] } }),
                    } as unknown as WorkspacesApi,
                }}
            >
                <WorkspaceContext.Provider
                    value={{
                        ready: true,
                        // Its own: the erasure stays for the page's lifetime.
                        workspace: { id: 'erasing-workspace' } as Workspace,
                    }}
                >
                    <Story />
                </WorkspaceContext.Provider>
            </APIContext.Provider>
        ),
    ],
    play: async function ({ canvas, canvasElement }) {
        const body = within(canvasElement.ownerDocument.body);
        await userEvent.type(
            canvas.getByPlaceholderText('Search workspace member...'),
            'xyz',
        );
        await waitFor(() => {
            expect(body.getByText('Alan Turing')).toBeInTheDocument();
        });

        eraseMember('erasing-workspace', alan.user_id);

        await waitFor(() => {
            expect(body.queryByText('Alan Turing')).toBeNull();
        });
        await expect(body.getByText('Ada Lovelace')).toBeInTheDocument();
    },
};

const nicknamed: WorkspacesWorkspaceMemberOutput = {
    account: 'active',
    email: 'contact@juliencrouzet.fr',
    first_name: 'Julien',
    is_admin: false,
    kind: 'person',
    last_name: 'Crouzet',
    nickname: 'tester officiel',
    picture: null,
    position: null,
    removed: false,
    since: '2026-01-01T00:00:00Z',
    time_zone: null,
    user_id: '0190a0e0-0000-7000-8000-000000000002',
};

/**
 * Each word typed is marked wherever it is: in the nickname, the full name
 * or the email, as the server matches them.
 */
export const MarksWhatMatches: Story = {
    decorators: [
        (Story) => (
            <APIContext.Provider
                value={{
                    ...apiDefault,
                    workspaces: {
                        workspacesMembersGet: () =>
                            Promise.resolve({ data: { list: [nicknamed] } }),
                    } as unknown as WorkspacesApi,
                }}
            >
                <WorkspaceContext.Provider
                    value={{
                        ready: true,
                        workspace: { id: 'workspace-id' } as Workspace,
                    }}
                >
                    <div className={cn('w-96')}>
                        <Story />
                    </div>
                </WorkspaceContext.Provider>
            </APIContext.Provider>
        ),
    ],
    play: async function ({ canvas, canvasElement }) {
        const input = canvas.getByPlaceholderText('Search workspace member...');
        await userEvent.type(input, 'julien crou');

        const item = await waitFor(() => {
            const el =
                canvasElement.ownerDocument.body.querySelector<HTMLElement>(
                    '[data-slot="workspace-user-picker-item"]',
                );
            expect(el).not.toBeNull();
            return el as HTMLElement;
        });
        // The nickname first, then the full name.
        await expect(item).toHaveTextContent(
            'tester officiel · Julien Crouzet',
        );
        const marked = [
            ...item.querySelectorAll('[data-slot="highlight"]'),
        ].map((m) => m.textContent);
        // "Julien" and "Crou" in the full name; in the email, side by
        // side, one mark ("juliencrou"zet); nothing in the nickname.
        await expect(marked).toEqual(['Julien', 'Crou', 'juliencrou']);
    },
};
