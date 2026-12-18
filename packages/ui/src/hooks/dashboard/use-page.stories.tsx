import { useMemo, useState } from 'react';

import DashboardContext, {
    type IDashboardContextValue,
    type IDashboardPage,
} from '@busypeople/ui/hooks/dashboard/context';
import useDashboardPage, {
    HEADER_HOLD_MS,
} from '@busypeople/ui/hooks/dashboard/use-page';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor } from 'storybook/test';

interface ICall {
    method: keyof IDashboardContextValue;
    value: unknown;
}

const PageConsumer = ({ page }: { page: IDashboardPage }) => {
    useDashboardPage(page);
    return null;
};

const Harness = ({
    initialMounted = true,
    page,
    updatedPage,
}: {
    initialMounted?: boolean;
    page: IDashboardPage;
    updatedPage?: IDashboardPage;
}) => {
    const [calls, setCalls] = useState<ICall[]>([]);
    const [mounted, setMounted] = useState(initialMounted);
    const [usingUpdated, setUsingUpdated] = useState(false);

    const ctx = useMemo<IDashboardContextValue>(
        () => ({
            setActions: (v) =>
                setCalls((c) => [...c, { method: 'setActions', value: v }]),
            // Not recorded: the stories follow the header's content.
            setBare: () => undefined,
            setBreadcrumb: (v) =>
                setCalls((c) => [...c, { method: 'setBreadcrumb', value: v }]),
            setCompact: () => undefined,
            setDescription: (v) =>
                setCalls((c) => [...c, { method: 'setDescription', value: v }]),
            setTitle: (v) =>
                setCalls((c) => [...c, { method: 'setTitle', value: v }]),
            setViews: (v) =>
                setCalls((c) => [...c, { method: 'setViews', value: v }]),
        }),
        [],
    );

    const currentPage = usingUpdated && updatedPage ? updatedPage : page;

    return (
        <DashboardContext.Provider value={ctx}>
            {mounted && <PageConsumer page={currentPage} />}
            <button
                data-testid="toggle-mount"
                type="button"
                onClick={() => setMounted((m) => !m)}
            >
                Toggle mount
            </button>
            {updatedPage && (
                <button
                    data-testid="toggle-page"
                    type="button"
                    onClick={() => setUsingUpdated((u) => !u)}
                >
                    Toggle page
                </button>
            )}
            <span data-testid="call-count">{calls.length}</span>
            <ul data-testid="calls">
                {calls.map((c, i) => (
                    <li data-testid="call" key={i}>
                        {c.method}: {JSON.stringify(c.value)}
                    </li>
                ))}
            </ul>
        </DashboardContext.Provider>
    );
};

const meta: Meta<typeof Harness> = {
    component: Harness,
    title: 'Hooks/useDashboardPage',
};

export default meta;
type Story = StoryObj<typeof Harness>;

/** All four setters fire on mount with the supplied values. */
export const SetsAllFieldsOnMount: Story = {
    play: async ({ canvas }) => {
        const calls = canvas.getAllByTestId('call').map((el) => el.textContent);

        // setTitle, setDescription, setBreadcrumb, setActions, setViews — in
        // that order.
        expect(calls).toHaveLength(5);
        expect(calls[0]).toContain('setTitle');
        expect(calls[0]).toContain('"My title"');
        expect(calls[1]).toContain('setDescription');
        expect(calls[1]).toContain('"My description"');
        expect(calls[2]).toContain('setBreadcrumb');
        expect(calls[2]).toContain('"Home"');
        expect(calls[3]).toContain('setActions');
        expect(calls[3]).toContain('"Create"');
        expect(calls[4]).toContain('setViews');
        expect(calls[4]).toContain('"Code"');
    },
    render: () => (
        <Harness
            page={{
                actions: [{ href: '/new', label: 'Create' }],
                breadcrumb: [{ href: '/', label: 'Home' }, { label: 'Page' }],
                description: 'My description',
                title: 'My title',
                views: [
                    { active: true, href: '/list', label: 'List' },
                    { href: '/code', label: 'Code' },
                ],
            }}
        />
    ),
};

/**
 * All five setters are called with `null` once the consumer has been gone
 * for a moment (the header waits for a next page's).
 */
export const ClearsOnUnmount: Story = {
    play: async ({ canvas }) => {
        // 5 calls from initial mount.
        expect(canvas.getByTestId('call-count').textContent).toBe('5');

        await userEvent.click(canvas.getByTestId('toggle-mount'));

        // Held first, then 5 more calls (each setter receives null).
        expect(canvas.getByTestId('call-count').textContent).toBe('5');
        await waitFor(
            () =>
                expect(canvas.getByTestId('call-count').textContent).toBe('10'),
            { timeout: HEADER_HOLD_MS * 4 },
        );

        const calls = canvas.getAllByTestId('call').map((el) => el.textContent);
        expect(calls.slice(5).every((c) => c?.endsWith(': null'))).toBe(true);
    },
    render: () => (
        <Harness
            page={{
                description: 'desc',
                title: 'title',
            }}
        />
    ),
};

/** Re-renders with the same payload do not re-call the setters. */
export const SnapshotDedupesStableValues: Story = {
    play: async ({ canvas }) => {
        // Initial mount fires 5 calls.
        expect(canvas.getByTestId('call-count').textContent).toBe('5');

        // Toggle to the "updated" page that has the SAME serializable values.
        await userEvent.click(canvas.getByTestId('toggle-page'));
        expect(canvas.getByTestId('call-count').textContent).toBe('5');

        // Toggle back — still no new calls.
        await userEvent.click(canvas.getByTestId('toggle-page'));
        expect(canvas.getByTestId('call-count').textContent).toBe('5');
    },
    render: () => (
        <Harness
            page={{
                actions: [{ href: '/new', label: 'Create' }],
                description: 'desc',
                title: 'title',
            }}
            updatedPage={{
                // Same values, fresh references.
                actions: [{ href: '/new', label: 'Create' }],
                description: 'desc',
                title: 'title',
            }}
        />
    ),
};

/** A meaningful change re-fires the setters. */
export const UpdatesOnMeaningfulChange: Story = {
    play: async ({ canvas }) => {
        expect(canvas.getByTestId('call-count').textContent).toBe('5');

        await userEvent.click(canvas.getByTestId('toggle-page'));

        // Effect deps changed: the new effect fires 5 calls with the
        // updated values, and the header is never cleared in between.
        expect(canvas.getByTestId('call-count').textContent).toBe('10');
        await new Promise((r) => setTimeout(r, HEADER_HOLD_MS * 2));
        expect(canvas.getByTestId('call-count').textContent).toBe('10');

        const calls = canvas.getAllByTestId('call').map((el) => el.textContent);
        // The last 5 calls carry the updated title.
        expect(calls[5]).toContain('"Updated title"');
    },
    render: () => (
        <Harness
            page={{ description: 'desc', title: 'Initial title' }}
            updatedPage={{ description: 'desc', title: 'Updated title' }}
        />
    ),
};
