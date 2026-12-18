import * as React from 'react';

import type {
    ProjectsApi,
    ProjectsTaskOutput,
    UsersApi,
    WorkspacesApi,
} from '@busypeople/server/client/api';
import { Button } from '@busypeople/ui/components/button';
import { TaskPopover } from '@busypeople/ui/components/task-popover';
import APIContext from '@busypeople/ui/hooks/api/context';
import apiDefault from '@busypeople/ui/hooks/api/default';
import AuthContext, { type User } from '@busypeople/ui/hooks/auth/context';
import authDefault from '@busypeople/ui/hooks/auth/default';
import WorkspaceContext, {
    type Workspace,
} from '@busypeople/ui/hooks/workspace/context';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';

const task: ProjectsTaskOutput = {
    comments_count: 0,
    created_at: '2026-11-01T00:00:00Z',
    created_via_app: null,
    due_date: '2026-11-20T00:00:00.000+01:00',
    id: 't1',
    labels: [
        {
            category: {
                color: '#7c3aed',
                id: 'k1',
                multiple: false,
                name: 'priority',
                priority: 0,
                short: null,
            },
            id: 'v1',
            value: {
                color: '#dc2626',
                id: 'v1',
                name: 'high',
                position: 0,
                short: null,
            },
        },
    ] as ProjectsTaskOutput['labels'],
    milestone: 'm1',
    name: 'Ship the new dashboard',
    number: 12,
    position: 0,
    project: 'p1',
    sprint: 3,
    status: 's1',
    updated_at: '2026-11-01T00:00:00Z',
    updated_via_app: null,
};

/** The services a popup reads: the task, its project, the user's role. */
function services({
    member,
    missing = false,
}: {
    member: boolean;
    missing?: boolean;
}) {
    return {
        ...apiDefault,
        projects: {
            projectsIdMembersGet: () =>
                Promise.resolve({
                    data: {
                        list: member
                            ? [{ is_admin: false, user_id: 'me' }]
                            : [],
                    },
                }),
            projectsIdMilestonesGet: () =>
                Promise.resolve({
                    data: { list: [{ id: 'm1', name: 'Beta' }] },
                }),
            projectsIdTaskStatusesGet: () =>
                Promise.resolve({
                    data: {
                        list: [{ color: '#2563eb', id: 's1', name: 'Doing' }],
                    },
                }),
            projectsTasksByNumberNumberGet: () =>
                missing
                    ? Promise.reject(new Error('not found'))
                    : Promise.resolve({ data: task }),
        } as unknown as ProjectsApi,
        users: {
            usersUserIdWorkspacesGet: () =>
                Promise.resolve({
                    data: { memberships: [{ id: 'w1', is_admin: false }] },
                }),
        } as unknown as UsersApi,
        workspaces: {} as WorkspacesApi,
    };
}

/** A button opening the popup, with these services. */
function Harness({
    member,
    missing,
    readOnly = false,
}: {
    member: boolean;
    missing?: boolean;
    /** The workspace is read-only. */
    readOnly?: boolean;
}) {
    const api = React.useMemo(
        () => services({ member, missing }),
        [member, missing],
    );
    return (
        <APIContext.Provider value={api}>
            <AuthContext.Provider
                value={{
                    ...authDefault,
                    ready: true,
                    user: { id: 'me' } as User,
                }}
            >
                <WorkspaceContext.Provider
                    value={{
                        ready: true,
                        state: readOnly ? 'read_only' : 'active',
                        workspace: { id: 'w1' } as Workspace,
                    }}
                >
                    <TaskPopover href="/tasks/12" number={12}>
                        <Button type="button">#12</Button>
                    </TaskPopover>
                </WorkspaceContext.Provider>
            </AuthContext.Provider>
        </APIContext.Provider>
    );
}

const meta: Meta<typeof Harness> = {
    args: { member: true },
    component: Harness,
    title: 'UI/TaskPopover',
};

export default meta;
type Story = StoryObj<typeof Harness>;

/**
 * Its details at a glance: status, due date (late), sprint, milestone,
 * labels; a member can edit it.
 */
export const ForAMember: Story = {
    play: async ({ canvas, canvasElement }) => {
        await userEvent.click(canvas.getByRole('button', { name: '#12' }));
        const body = within(canvasElement.ownerDocument.body);
        const popup = await body.findByText('Ship the new dashboard');
        const card = popup.closest('[data-slot="task-popover"]') as HTMLElement;
        const details = within(card);
        await expect(details.getByText('Doing')).toBeInTheDocument();
        await expect(details.getByText(/Overdue/)).toBeInTheDocument();
        await expect(details.getByText('Sprint 3')).toBeInTheDocument();
        await expect(details.getByText('Beta')).toBeInTheDocument();
        await expect(
            details.getByLabelText('priority::high'),
        ).toBeInTheDocument();
        const edit = await details.findByRole('link', { name: 'Edit' });
        await expect(edit).toHaveAttribute('href', '/tasks/12');
    },
};

/** Not in its project: it can only be opened. */
export const ForAnotherMember: Story = {
    args: { member: false },
    play: async ({ canvas, canvasElement }) => {
        await userEvent.click(canvas.getByRole('button', { name: '#12' }));
        const body = within(canvasElement.ownerDocument.body);
        await waitFor(() =>
            expect(
                body.getByRole('link', { name: 'Open' }),
            ).toBeInTheDocument(),
        );
        await expect(body.queryByRole('link', { name: 'Edit' })).toBeNull();
    },
};

/** A member, in a read-only workspace: it can only be opened. */
export const InReadOnlyWorkspace: Story = {
    args: { member: true, readOnly: true },
    play: async ({ canvas, canvasElement }) => {
        await userEvent.click(canvas.getByRole('button', { name: '#12' }));
        const body = within(canvasElement.ownerDocument.body);
        await waitFor(() =>
            expect(
                body.getByRole('link', { name: 'Open' }),
            ).toBeInTheDocument(),
        );
        await expect(body.queryByRole('link', { name: 'Edit' })).toBeNull();
    },
};

/** Deleted or out of reach: said. */
export const Unavailable: Story = {
    args: { missing: true },
    play: async ({ canvas, canvasElement }) => {
        await userEvent.click(canvas.getByRole('button', { name: '#12' }));
        await expect(
            await within(canvasElement.ownerDocument.body).findByText(
                'This task can’t be shown.',
            ),
        ).toBeInTheDocument();
    },
};
