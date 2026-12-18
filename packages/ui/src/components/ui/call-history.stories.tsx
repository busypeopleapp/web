import { oauthMockCalls, parseItemsRange } from '@busypeople/lib/mocks/oauth';
import type { OauthCallOutput } from '@busypeople/server/client/api';
import { CallHistory } from '@busypeople/ui/components/call-history';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, within } from 'storybook/test';

/** Eleven calls, paged by the `Range` asked for. */
const allCalls = oauthMockCalls(11);
const fetchPage = fn((range: string) => {
    const [start, end] = parseItemsRange(range, allCalls.length);
    return Promise.resolve({
        data: { list: allCalls.slice(start, end + 1) },
        status: 200,
    });
});

const meta: Meta<typeof CallHistory<OauthCallOutput>> = {
    args: {
        // What a call did, as its caller says it: here its raw name, marked.
        action: (call: OauthCallOutput) => ({
            label: `Did ${call.tool}`,
            title: call.tool,
        }),
        deps: [],
        fetchPage,
        name: 'stories:call-history',
    },
    beforeEach: () => {
        fetchPage.mockClear();
    },
    component: CallHistory<OauthCallOutput>,
    title: 'UI/CallHistory',
};

export default meta;
type Story = StoryObj<typeof meta>;

/** Each call: what it did in the caller's words, on what, how it went. */
export const Lists: Story = {
    play: async ({ canvas }) => {
        const activity = within(
            await canvas.findByRole('list', { name: 'Activity' }),
        );
        const action = await activity.findByText('Did update_task');
        await expect(action).toHaveAttribute('title', 'update_task');
        await expect(
            activity.getByRole('link', { name: 'Onboarding guide' }),
        ).toHaveAttribute('href', '/docs/00000000-0000-4000-8000-0000000000d1');
        await expect(activity.getByText('Denied')).toBeInTheDocument();
        await expect(fetchPage).toHaveBeenCalledWith('items=0-49');
    },
};

/** A project group: its icon and name, linking to its page by id. */
export const ProjectGroup: Story = {
    args: {
        fetchPage: () =>
            Promise.resolve({
                data: {
                    list: [
                        {
                            ...allCalls[0],
                            target: {
                                id: 'g1',
                                label: 'Platform',
                                type: 'project_group',
                            },
                            tool: 'get_project_group',
                        },
                    ],
                },
                status: 200,
            }),
    },
    play: async ({ canvas }) => {
        const activity = within(
            await canvas.findByRole('list', { name: 'Activity' }),
        );
        await expect(
            await activity.findByRole('link', { name: 'Platform' }),
        ).toHaveAttribute('href', '/project-groups/g1');
        await expect(
            activity.getByRole('img', { name: 'Project group' }),
        ).toBeInTheDocument();
    },
};

/** No call yet. */
export const Empty: Story = {
    args: {
        fetchPage: () => Promise.resolve({ data: { list: [] }, status: 200 }),
    },
    play: async ({ canvas }) => {
        await expect(
            await canvas.findByText('No activity yet.'),
        ).toBeInTheDocument();
    },
};
