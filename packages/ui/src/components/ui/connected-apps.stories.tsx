import * as React from 'react';

import {
    oauthMockCalls,
    oauthMockGrants,
    parseItemsRange,
} from '@busypeople/lib/mocks/oauth';
import type { OauthApi } from '@busypeople/server/client/api';
import { ConnectedApps } from '@busypeople/ui/components/connected-apps';
import APIContext from '@busypeople/ui/hooks/api/context';
import apiDefault from '@busypeople/ui/hooks/api/default';
import WorkspaceContext, {
    type Workspace,
} from '@busypeople/ui/hooks/workspace/context';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';

const list = fn();
const calls = fn();
const remove = fn();

/** Every call of the first app, paged by the `Range` asked for. */
const allCalls = oauthMockCalls(11);

/** Providers answering with `grants`, the calls above, and deletes. */
const withGrants =
    (grants: () => Promise<unknown>) => (Story: React.ComponentType) => {
        list.mockImplementation(grants);
        return (
            <APIContext.Provider
                value={{
                    ...apiDefault,
                    oauth: {
                        oauthGrantsGet: list,
                        oauthGrantsIdCallsGet: calls,
                        oauthGrantsIdDelete: remove,
                    } as unknown as OauthApi,
                    ready: true,
                }}
            >
                <WorkspaceContext.Provider
                    value={{
                        ready: true,
                        workspace: { id: 'w1', name: 'Acme' } as Workspace,
                    }}
                >
                    <Story />
                </WorkspaceContext.Provider>
            </APIContext.Provider>
        );
    };

const meta: Meta<typeof ConnectedApps> = {
    args: { mcpAccess: <p>MCP block</p> },
    beforeEach: () => {
        list.mockReset();
        remove.mockReset();
        remove.mockResolvedValue({ status: 204 });
        calls.mockReset();
        calls.mockImplementation((_w: string, _id: string, range: string) => {
            const [start, end] = parseItemsRange(range, allCalls.length);
            return Promise.resolve({
                data: { list: allCalls.slice(start, end + 1) },
                status: 200,
            });
        });
    },
    component: ConnectedApps,
    title: 'UI/ConnectedApps',
};

export default meta;
type Story = StoryObj<typeof ConnectedApps>;

/** Each app: its access, when it was connected and used, its calls. */
export const Lists: Story = {
    decorators: [
        withGrants(() =>
            Promise.resolve({ data: { list: oauthMockGrants() } }),
        ),
    ],
    play: async ({ canvas }) => {
        // Claude holds two grants: each says what it reaches.
        const claude = await canvas.findByRole('article', {
            name: 'Claude, MCP server',
        });
        const inClaude = within(claude);
        await expect(inClaude.getByText('MCP server')).toBeInTheDocument();
        await expect(inClaude.getByText('Read and write')).toBeInTheDocument();
        await expect(
            inClaude.getByText('Can invite external people'),
        ).toBeInTheDocument();
        await expect(inClaude.getByText('42 calls')).toBeInTheDocument();
        // A resource unknown here: its name and scopes as they are.
        const files = within(
            canvas.getByRole('article', { name: 'Claude, files' }),
        );
        await expect(files.getByText('files')).toBeInTheDocument();
        await expect(files.getByText('files:read')).toBeInTheDocument();

        // One grant: no resource said.
        const cursor = canvas.getByRole('article', { name: 'Cursor' });
        await expect(within(cursor).getByText('Read only')).toBeInTheDocument();
        await expect(within(cursor).queryByText('MCP server')).toBeNull();

        const chatgpt = canvas.getByRole('article', { name: 'ChatGPT' });
        await expect(within(chatgpt).getByText('Never')).toBeInTheDocument();
        // Writes, without inviting people from outside.
        await expect(
            within(chatgpt).getByText('Read and write'),
        ).toBeInTheDocument();
        await expect(
            within(chatgpt).queryByText('Can invite external people'),
        ).toBeNull();
        await expect(within(chatgpt).getByText('0 calls')).toBeInTheDocument();
        // How to connect another one, under the list.
        await expect(canvas.getByText('MCP block')).toBeInTheDocument();
    },
};

/**
 * The history: tools in words (the raw name for an unknown one), targets
 * linked when they have a page, outcomes, durations.
 */
export const ShowsActivity: Story = {
    decorators: [
        withGrants(() =>
            Promise.resolve({ data: { list: oauthMockGrants().slice(0, 1) } }),
        ),
    ],
    play: async ({ canvas }) => {
        await userEvent.click(
            await canvas.findByRole('button', { name: 'Show activity' }),
        );
        const activity = within(
            await canvas.findByRole('list', { name: 'Activity' }),
        );
        await expect(
            await activity.findByText('Updated a task'),
        ).toBeInTheDocument();
        // A task needs its project: not linked.
        await expect(
            activity.queryByRole('link', { name: '#42 Fix login' }),
        ).toBeNull();
        await expect(activity.getByText('#42 Fix login')).toBeInTheDocument();
        // A document is.
        await expect(
            activity.getByRole('link', { name: 'Onboarding guide' }),
        ).toHaveAttribute('href', '/docs/00000000-0000-4000-8000-0000000000d1');
        await expect(activity.getByText('Denied')).toBeInTheDocument();
        await expect(
            activity.getByText('You can’t post in this channel.'),
        ).toBeInTheDocument();
        await expect(activity.getByText('Too many calls')).toBeInTheDocument();
        await expect(activity.getByText('Failed')).toBeInTheDocument();
        await expect(activity.getByText('84 ms')).toBeInTheDocument();
        // Not a known tool: its name.
        await expect(activity.getByText('summarize_week')).toBeInTheDocument();
        // The board and planning tools.
        await expect(activity.getByText('Moved a task')).toBeInTheDocument();
        await expect(
            activity.getByText('#57 Ship the beta'),
        ).toBeInTheDocument();
        await expect(activity.getByText('Listed sprints')).toBeInTheDocument();
        // Targets' kinds: a known one by name, an unknown one by its own.
        await expect(
            activity.getAllByRole('img', { name: 'Task' }).length,
        ).toBeGreaterThan(0);
        await expect(
            activity.getByRole('img', { name: 'milestone' }),
        ).toHaveAttribute('data-target-type', 'milestone');
        await expect(activity.getByText('Q1 launch')).toBeInTheDocument();
        await expect(calls).toHaveBeenCalledWith(
            'w1',
            oauthMockGrants()[0].id,
            'items=0-49',
        );
    },
};

/** Disconnect asks first, then the app leaves the list. */
export const Disconnects: Story = {
    decorators: [
        withGrants(() =>
            Promise.resolve({ data: { list: oauthMockGrants().slice(0, 2) } }),
        ),
    ],
    play: async ({ canvas, canvasElement }) => {
        const claude = await canvas.findByRole('article', { name: 'Claude' });
        await userEvent.click(
            within(claude).getByRole('button', { name: 'Disconnect' }),
        );
        const body = within(canvasElement.ownerDocument.body);
        const dialog = await body.findByRole('alertdialog');
        await expect(
            within(dialog).getByText(
                'Claude loses access to Acme. You can connect it again from the app.',
            ),
        ).toBeInTheDocument();
        await expect(remove).not.toHaveBeenCalled();
        await userEvent.click(
            within(dialog).getByRole('button', { name: /Confirm|Disconnect/ }),
        );
        await waitFor(() =>
            expect(remove).toHaveBeenCalledWith('w1', oauthMockGrants()[0].id),
        );
        await waitFor(() =>
            expect(
                canvas.queryByRole('article', { name: 'Claude' }),
            ).toBeNull(),
        );
        await expect(
            canvas.getByRole('article', { name: 'Cursor' }),
        ).toBeInTheDocument();
    },
};

/** None yet: what connected apps are, and how to connect one. */
export const Empty: Story = {
    decorators: [withGrants(() => Promise.resolve({ data: { list: [] } }))],
    play: async ({ canvas }) => {
        await expect(
            await canvas.findByText('No connected apps'),
        ).toBeInTheDocument();
        await expect(canvas.getByText('MCP block')).toBeInTheDocument();
    },
};

/** The list can't be read: said so. */
export const Fails: Story = {
    decorators: [withGrants(() => Promise.reject(new Error('down')))],
    play: async ({ canvas }) => {
        await expect(
            await canvas.findByText('Your connected apps couldn’t be loaded.'),
        ).toBeInTheDocument();
    },
};
