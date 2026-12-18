import { useState } from 'react';

import {
    Tabs,
    TabsContent,
    TabsList,
    TabsTrigger,
} from '@busypeople/ui/components/tabs';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor } from 'storybook/test';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const meta: Meta<any> = {
    args: {
        onValueChange: fn(),
    },
    component: Tabs,
    tags: ['autodocs'],
    title: 'UI/Tabs',
};

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
    play: async function ({ args, canvas }) {
        const overview = canvas.getByRole('tab', { name: 'Overview' });
        const kanban = canvas.getByRole('tab', { name: 'Kanban' });

        await expect(overview).toHaveAttribute('data-state', 'active');
        await expect(canvas.getByRole('tabpanel')).toHaveTextContent(
            'Overview content',
        );

        await userEvent.click(kanban);

        await expect(kanban).toHaveAttribute('data-state', 'active');
        await expect(canvas.getByRole('tabpanel')).toHaveTextContent(
            'Kanban content',
        );
        await expect(args.onValueChange).toHaveBeenCalledWith('kanban');
    },
    render: (args) => (
        <Tabs {...args} defaultValue="overview">
            <TabsList>
                <TabsTrigger value="overview">Overview</TabsTrigger>
                <TabsTrigger value="kanban">Kanban</TabsTrigger>
            </TabsList>
            <TabsContent value="overview">Overview content</TabsContent>
            <TabsContent value="kanban">Kanban content</TabsContent>
        </Tabs>
    ),
};

export const Controlled: Story = {
    play: async function ({ args, canvas }) {
        const kanban = canvas.getByRole('tab', { name: 'Kanban' });

        await expect(kanban).toHaveAttribute('data-state', 'active');

        // A controlled Tabs reports the change but lets the owner decide.
        await userEvent.click(canvas.getByRole('tab', { name: 'Overview' }));

        await expect(args.onValueChange).toHaveBeenCalledWith('overview');
        await expect(kanban).toHaveAttribute('data-state', 'active');
    },
    render: (args) => (
        <Tabs {...args} value="kanban">
            <TabsList>
                <TabsTrigger value="overview">Overview</TabsTrigger>
                <TabsTrigger value="kanban">Kanban</TabsTrigger>
            </TabsList>
            <TabsContent value="overview">Overview content</TabsContent>
            <TabsContent value="kanban">Kanban content</TabsContent>
        </Tabs>
    ),
};

export const Line: Story = {
    play: async function ({ canvas }) {
        const list = canvas.getByRole('tablist');
        const overview = canvas.getByRole('tab', { name: 'Overview' });
        const kanban = canvas.getByRole('tab', { name: 'Kanban' });

        // A line runs below the whole row of tabs.
        await expect(list).toHaveAttribute('data-variant', 'line');
        await expect(getComputedStyle(list).borderBottomWidth).toBe('1px');

        // The active tab is underlined, without the pill background; the
        // inactive one keeps a transparent underline.
        const active = getComputedStyle(overview);
        await expect(active.borderBottomWidth).toBe('2px');
        await expect(active.backgroundColor).toBe('rgba(0, 0, 0, 0)');
        await expect(active.borderBottomColor).not.toBe(
            getComputedStyle(kanban).borderBottomColor,
        );
    },
    render: (args) => (
        <Tabs {...args} defaultValue="overview">
            <TabsList variant="line">
                <TabsTrigger value="overview">Overview</TabsTrigger>
                <TabsTrigger value="kanban">Kanban</TabsTrigger>
            </TabsList>
            <TabsContent value="overview">Overview content</TabsContent>
            <TabsContent value="kanban">Kanban content</TabsContent>
        </Tabs>
    ),
};

/** Whether the glass pill sits exactly under this tab. */
const underTab = (tab: HTMLElement) => {
    const pill = tab
        .closest('[data-slot="tabs-list"]')
        ?.querySelector<HTMLElement>('[data-slot="tabs-indicator"]');
    return (
        !!pill &&
        !pill.hidden &&
        pill.style.width === `${tab.offsetWidth}px` &&
        pill.style.transform === `translateX(${tab.offsetLeft}px)`
    );
};

/** Glass tabs with a button adding one, like a new board. */
const GlassHarness = () => {
    const [boards, setBoards] = useState(['Bugs', 'Sprint 12']);
    return (
        <div
            style={{
                background:
                    'radial-gradient(60% 80% at 12% 0%, rgb(132 120 255 / 0.35), transparent 70%)',
                padding: 24,
            }}
        >
            <Tabs defaultValue="overview">
                <TabsList variant="glass">
                    <TabsTrigger value="overview">Overview</TabsTrigger>
                    <TabsTrigger value="general">General board</TabsTrigger>
                    {boards.map((b) => (
                        <TabsTrigger key={b} value={b}>
                            {b}
                        </TabsTrigger>
                    ))}
                </TabsList>
                <TabsContent value="overview">Overview content</TabsContent>
            </Tabs>
            <button
                type="button"
                onClick={() => setBoards((l) => ['A new board', ...l])}
            >
                Add a board
            </button>
        </div>
    );
};

export const Glass: Story = {
    play: async function ({ canvas }) {
        const overview = canvas.getByRole('tab', { name: 'Overview' });
        const general = canvas.getByRole('tab', { name: 'General board' });

        // The pill starts under the active tab, and follows a click.
        await waitFor(() => expect(underTab(overview)).toBe(true));
        await userEvent.click(general);
        await waitFor(() => expect(underTab(general)).toBe(true));

        // The keyboard moves it too.
        await userEvent.keyboard('{ArrowRight}');
        const bugs = canvas.getByRole('tab', { name: 'Bugs' });
        await expect(bugs).toHaveAttribute('data-state', 'active');
        await waitFor(() => expect(underTab(bugs)).toBe(true));

        // A tab added before the active one shifts it: the pill follows.
        await userEvent.click(
            canvas.getByRole('button', { name: 'Add a board' }),
        );
        await waitFor(() => expect(underTab(bugs)).toBe(true));
    },
    render: () => <GlassHarness />,
};

export const GlassSlidesUnlessReducedMotion: Story = {
    play: async function ({ canvasElement }) {
        const pill = canvasElement.querySelector<HTMLElement>(
            '[data-slot="tabs-indicator"]',
        );
        // Once placed, the pill slides, except for reduced motion.
        await waitFor(() =>
            expect(pill).toHaveClass('transition-[transform,width]'),
        );
        await expect(pill).toHaveClass('motion-reduce:transition-none');
        await expect(pill).toHaveAttribute('aria-hidden');
    },
    render: () => <GlassHarness />,
};

/**
 * Too many tabs for the room: the bar scrolls, its edges with more beyond
 * them faded (the right one first, both once scrolled a little).
 */
export const GlassFadesItsCutEdges: Story = {
    play: async ({ canvasElement }) => {
        const list = canvasElement.querySelector(
            '[data-slot="tabs-list"]',
        ) as HTMLElement;
        await waitFor(() =>
            expect(list.style.maskImage).toMatch(/black calc.*transparent\)$/),
        );
        await expect(list.style.maskImage).not.toMatch(
            /\(to right, transparent/,
        );
        list.scrollLeft = 40;
        list.dispatchEvent(new Event('scroll'));
        await waitFor(() =>
            expect(list.style.maskImage).toMatch(/\(to right, transparent/),
        );
    },
    render: () => (
        <div style={{ width: 240 }}>
            <Tabs defaultValue="overview">
                <TabsList variant="glass">
                    {[
                        'overview',
                        'board',
                        'tasks',
                        'calendar',
                        'documents',
                    ].map((tab) => (
                        <TabsTrigger key={tab} value={tab}>
                            {tab}
                        </TabsTrigger>
                    ))}
                </TabsList>
            </Tabs>
        </div>
    ),
};
