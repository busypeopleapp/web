import * as React from 'react';

import type { WorkspacesApi } from '@busypeople/server/client/api';
import APIContext from '@busypeople/ui/hooks/api/context';
import apiDefault from '@busypeople/ui/hooks/api/default';
import WorkspaceSettingsProvider from '@busypeople/ui/hooks/workspace-settings/provider';
import useWorkspaceSettings from '@busypeople/ui/hooks/workspace-settings/use';
import WorkspaceContext, {
    type Workspace,
} from '@busypeople/ui/hooks/workspace/context';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, waitFor } from 'storybook/test';

const Harness = () => {
    const { chats, guests, mcpAvailable, mcpEnabled, ready } =
        useWorkspaceSettings();
    return (
        <div>
            <span data-testid="ready">{String(ready)}</span>
            <span data-testid="group">{chats.groupMaxMembers}</span>
            <span data-testid="private">{String(chats.privateEnabled)}</span>
            <span data-testid="length">{chats.messageMaxLength}</span>
            <span data-testid="guests">{guests.access}</span>
            <span data-testid="mcp">{String(mcpEnabled)}</span>
            <span data-testid="mcp-plan">{String(mcpAvailable)}</span>
        </div>
    );
};

/** Providers answering `GET /workspaces/settings` with `answer`. */
const withSettings =
    (answer: () => Promise<unknown>) => (Story: React.ComponentType) => (
        <APIContext.Provider
            value={{
                ...apiDefault,
                ready: true,
                workspaces: {
                    workspacesSettingsGet: answer,
                } as unknown as WorkspacesApi,
            }}
        >
            <WorkspaceContext.Provider
                value={{ ready: true, workspace: { id: 'w1' } as Workspace }}
            >
                <WorkspaceSettingsProvider>
                    <Story />
                </WorkspaceSettingsProvider>
            </WorkspaceContext.Provider>
        </APIContext.Provider>
    );

const meta: Meta<typeof Harness> = {
    component: Harness,
    title: 'Hooks/useWorkspaceSettings',
};

export default meta;
type Story = StoryObj<typeof Harness>;

export const ReadsChatSettings: Story = {
    decorators: [
        withSettings(() =>
            Promise.resolve({
                data: {
                    list: [
                        {
                            key: 'chats.group.max_members',
                            kind: 'int',
                            value: '20',
                        },
                        {
                            key: 'chats.private.enabled',
                            kind: 'bool',
                            value: 'false',
                        },
                        {
                            available: false,
                            key: 'guests.enabled',
                            kind: 'bool',
                            unavailable_reason: 'plan',
                            value: 'false',
                        },
                        {
                            available: true,
                            key: 'mcp.enabled',
                            kind: 'bool',
                            value: 'true',
                        },
                    ],
                },
            }),
        ),
    ],
    play: async ({ canvas }) => {
        await waitFor(() =>
            expect(canvas.getByTestId('ready').textContent).toBe('true'),
        );
        await expect(canvas.getByTestId('group').textContent).toBe('20');
        await expect(canvas.getByTestId('private').textContent).toBe('false');
        // Not listed: the default.
        await expect(canvas.getByTestId('length').textContent).toBe('4000');
        await expect(canvas.getByTestId('guests').textContent).toBe('plan');
        await expect(canvas.getByTestId('mcp').textContent).toBe('true');
        await expect(canvas.getByTestId('mcp-plan').textContent).toBe('true');
    },
};

export const KeepsDefaultsOnFailure: Story = {
    decorators: [withSettings(() => Promise.reject(new Error('down')))],
    play: async ({ canvas }) => {
        await waitFor(() =>
            expect(canvas.getByTestId('ready').textContent).toBe('true'),
        );
        await expect(canvas.getByTestId('group').textContent).toBe('10');
        await expect(canvas.getByTestId('private').textContent).toBe('true');
        await expect(canvas.getByTestId('guests').textContent).toBe('unknown');
        // Off until read.
        await expect(canvas.getByTestId('mcp').textContent).toBe('false');
        await expect(canvas.getByTestId('mcp-plan').textContent).toBe('false');
    },
};
