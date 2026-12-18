import * as React from 'react';

import { MCPAccess } from '@busypeople/ui/components/mcp-access';
import APIContext from '@busypeople/ui/hooks/api/context';
import apiDefault from '@busypeople/ui/hooks/api/default';
import WorkspaceContext, {
    type Workspace,
} from '@busypeople/ui/hooks/workspace/context';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';

const meta: Meta<typeof MCPAccess> = {
    args: { admin: false, enabled: true },
    component: MCPAccess,
    decorators: [
        (Story: React.ComponentType) => (
            <APIContext.Provider
                value={{ ...apiDefault, serverURL: 'https://api.example.com' }}
            >
                <WorkspaceContext.Provider
                    value={{
                        ready: true,
                        workspace: { id: 'w1', slug: 'acme' } as Workspace,
                    }}
                >
                    <Story />
                </WorkspaceContext.Provider>
            </APIContext.Provider>
        ),
    ],
    title: 'UI/MCPAccess',
};

export default meta;
type Story = StoryObj<typeof MCPAccess>;

/** On: the workspace's MCP URL, to copy, and what to do with it. */
export const On: Story = {
    play: async ({ canvas }) => {
        await expect(
            canvas.getByRole('textbox', { name: 'MCP server URL' }),
        ).toHaveValue('https://api.example.com/mcp/acme');
        await expect(
            canvas.getByRole('button', { name: 'Copy' }),
        ).toBeInTheDocument();
        await expect(
            canvas.getByText(/add a custom connector or MCP server/),
        ).toBeInTheDocument();
        await expect(canvas.getAllByRole('listitem')).toHaveLength(3);
    },
};

/** Not in the plan: says so; no URL, nothing to turn on. */
export const NotInPlan: Story = {
    args: {
        admin: true,
        available: false,
        enabled: false,
        settingsLink: <a href="/workspace/settings">Open the setting</a>,
    },
    play: async ({ canvas }) => {
        await expect(
            canvas.getByText(/plan doesn’t include AI assistants/),
        ).toBeInTheDocument();
        await expect(canvas.queryByRole('link')).toBeNull();
        await expect(canvas.queryByRole('textbox')).toBeNull();
    },
};

/** Off, for an admin: turn it on, with a link to the setting. */
export const OffForAdmin: Story = {
    args: {
        admin: true,
        enabled: false,
        settingsLink: <a href="/workspace/settings">Open the setting</a>,
    },
    play: async ({ canvas }) => {
        await expect(
            canvas.getByText(/Turn on “AI assistants/),
        ).toBeInTheDocument();
        await expect(
            canvas.getByRole('link', { name: 'Open the setting' }),
        ).toBeInTheDocument();
        await expect(canvas.queryByRole('textbox')).toBeNull();
    },
};

/** Off, for a member: ask an admin, no link. */
export const OffForMember: Story = {
    args: {
        enabled: false,
        settingsLink: <a href="/workspace/settings">Open the setting</a>,
    },
    play: async ({ canvas }) => {
        await expect(
            canvas.getByText(/Ask a workspace admin to enable them/),
        ).toBeInTheDocument();
        await expect(canvas.queryByRole('link')).toBeNull();
        await expect(canvas.queryByRole('textbox')).toBeNull();
    },
};
