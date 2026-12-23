import { oauthMockCalls, parseItemsRange } from '@busypeople/lib/mocks/oauth';
import type { OauthCallOutput } from '@busypeople/server/client/api';
import { CallHistory } from '@busypeople/ui/components/call-history';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';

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
        await expect(fetchPage).toHaveBeenCalledWith('items=0-19');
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

/** Forty-five calls, given by page with their total, as the server does. */
const manyCalls = oauthMockCalls(45);
const manyPages = (range: string) => {
    const [start, end] = parseItemsRange(range, manyCalls.length);
    const list = manyCalls.slice(start, end + 1);
    return Promise.resolve({
        data: { list },
        headers: {
            'content-range': `items=${start}-${start + list.length - 1}/${manyCalls.length}`,
        },
        status: 206,
    });
};
const fetchMany = fn(manyPages);

/** One page at a time: the next one takes its place, only when asked. */
export const Pages: Story = {
    args: { fetchPage: fetchMany },
    beforeEach: () => {
        fetchMany.mockClear();
    },
    play: async ({ canvas }) => {
        const button = (name: string) => canvas.getByRole('button', { name });
        const shows = (rows: number, from: number) =>
            waitFor(async () => {
                const items = canvas.getAllByRole('listitem');
                await expect(items).toHaveLength(rows);
                await expect(
                    items[0].querySelector('time')?.getAttribute('datetime'),
                ).toBe(manyCalls[from].created_at);
            });
        await canvas.findByRole('list', { name: 'Activity' });
        await shows(20, 0);
        await expect(button('Previous page')).toBeDisabled();

        // Its end in sight, nothing more is loaded.
        button('Next page').scrollIntoView();
        await new Promise((resolve) => setTimeout(resolve, 200));
        await expect(fetchMany).toHaveBeenCalledTimes(1);

        await userEvent.click(button('Next page'));
        await shows(20, 20);
        await userEvent.click(button('Page 3'));
        await shows(5, 40);
        await expect(button('Next page')).toBeDisabled();
        await expect(fetchMany).toHaveBeenLastCalledWith('items=40-59');
        await userEvent.click(button('Previous page'));
        await shows(20, 20);
    },
};

const fetchFailing = fn(manyPages);

/** A page that can't be loaded: said so, and the others stay in reach. */
export const PageFails: Story = {
    args: { fetchPage: fetchFailing },
    beforeEach: () => {
        fetchFailing.mockReset();
        fetchFailing.mockImplementation(manyPages);
    },
    play: async ({ canvas }) => {
        await canvas.findByRole('list', { name: 'Activity' });
        fetchFailing.mockRejectedValueOnce(new Error('down'));
        await userEvent.click(
            canvas.getByRole('button', { name: 'Next page' }),
        );
        await expect(await canvas.findByRole('alert')).toHaveTextContent(
            'The activity couldn’t be loaded.',
        );
        await userEvent.click(canvas.getByRole('button', { name: 'Page 1' }));
        await waitFor(() =>
            expect(canvas.getAllByRole('listitem')).toHaveLength(20),
        );
        await expect(canvas.queryByRole('alert')).toBeNull();
    },
};
