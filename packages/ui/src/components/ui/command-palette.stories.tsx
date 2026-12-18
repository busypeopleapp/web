import { useState } from 'react';

import {
    CommandPalette,
    type ICommandPaletteGroup,
} from '@busypeople/ui/components/command-palette';

import type { Meta, StoryObj } from '@storybook/react-vite';
import {
    FileText,
    FolderKanban,
    LayoutDashboard,
    SquareCheckBig,
} from 'lucide-react';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';

const PROJECTS = ['Website redesign', 'Mobile app'];

/** A palette with two levels: Go to, then Projects, then a project. */
function Harness({
    context = null,
    onOpen,
}: {
    context?: null | string;
    onOpen: (what: string) => void;
}) {
    const [open, setOpen] = useState(true);
    const [query, setQuery] = useState('');
    const [scope, setScope] = useState<string[]>([]);
    const enter = (level: string) => {
        setScope((s) => [...s, level]);
        setQuery('');
    };
    const match = (label: string) =>
        label.toLowerCase().includes(query.toLowerCase());

    let groups: ICommandPaletteGroup[];
    if (scope.length === 0) {
        groups = [
            {
                heading: 'Go to',
                id: 'goto',
                items: [
                    {
                        icon: LayoutDashboard,
                        id: 'overview',
                        label: 'Overview',
                        onSelect: () => onOpen('overview'),
                    },
                    {
                        icon: FolderKanban,
                        id: 'projects',
                        label: 'Projects',
                        onInside: () => enter('Projects'),
                        onSelect: () => onOpen('projects'),
                    },
                ].filter((i) => match(i.label)),
            },
        ];
    } else if (scope.length === 1) {
        groups = [
            {
                heading: 'Projects',
                id: 'projects',
                items: PROJECTS.filter(match).map((p) => ({
                    icon: FolderKanban,
                    id: `project:${p}`,
                    label: p,
                    onInside: () => enter(p),
                    onSelect: () => onOpen(p),
                })),
            },
        ];
    } else {
        groups = [
            {
                heading: scope.at(-1)!,
                id: 'project',
                items: [
                    {
                        icon: FileText,
                        id: 'page:brief',
                        label: 'Brief',
                        meta: 'Page',
                        onSelect: () => onOpen('brief'),
                    },
                ].filter((i) => match(i.label)),
            },
        ];
    }

    return (
        <CommandPalette
            context={context}
            groups={groups}
            open={open}
            query={query}
            scope={scope}
            onBack={() => setScope((s) => s.slice(0, -1))}
            onOpenChange={setOpen}
            onQueryChange={setQuery}
        />
    );
}

const meta: Meta<typeof Harness> = {
    args: { onOpen: fn() },
    component: Harness,
    title: 'UI/CommandPalette',
};

export default meta;
type Story = StoryObj<typeof Harness>;

const body = (canvasElement: HTMLElement) =>
    within(canvasElement.ownerDocument.body);

export const Default: Story = {
    play: async ({ args, canvasElement }) => {
        const page = body(canvasElement);
        const field = await page.findByRole('combobox');
        await waitFor(() => expect(field).toHaveFocus());
        await expect(page.getByText('Go to')).toBeVisible();
        // ↵ opens the first choice.
        await userEvent.keyboard('{Enter}');
        await expect(args.onOpen).toHaveBeenCalledWith('overview');
    },
};

export const DrillsInAndBack: Story = {
    play: async ({ args, canvasElement }) => {
        const page = body(canvasElement);
        const field = await page.findByRole('combobox');
        await waitFor(() => expect(field).toHaveFocus());

        // → on Projects goes inside; → on a project, inside it.
        await userEvent.keyboard('{ArrowDown}{ArrowRight}');
        await expect(await page.findByText('Projects ›')).toBeVisible();
        await expect(page.getByText('Mobile app')).toBeVisible();
        await userEvent.keyboard('{ArrowRight}');
        await expect(await page.findByText('Website redesign ›')).toBeVisible();

        // Filtering inside the level, then ↵.
        await userEvent.type(field, 'bri');
        await userEvent.keyboard('{Enter}');
        await expect(args.onOpen).toHaveBeenCalledWith('brief');

        // ← in an empty field goes back up, one level at a time.
        await userEvent.clear(field);
        await userEvent.keyboard('{ArrowLeft}');
        await waitFor(() =>
            expect(page.queryByText('Website redesign ›')).toBeNull(),
        );
        await expect(page.getByText('Projects ›')).toBeVisible();
        await userEvent.keyboard('{Backspace}');
        await expect(await page.findByText('Overview')).toBeVisible();
    },
};

export const EnterOpensWhatHasALevel: Story = {
    play: async ({ args, canvasElement }) => {
        const page = body(canvasElement);
        const field = await page.findByRole('combobox');
        await waitFor(() => expect(field).toHaveFocus());
        // ↵ opens Projects itself; its chevron goes inside instead.
        await userEvent.keyboard('{ArrowDown}{Enter}');
        await expect(args.onOpen).toHaveBeenCalledWith('projects');
        await userEvent.click(
            page.getByRole('button', { name: 'Look inside' }),
        );
        await expect(await page.findByText('Projects ›')).toBeVisible();
    },
};

export const FirstChoiceAfterTyping: Story = {
    play: async ({ args, canvasElement }) => {
        const page = body(canvasElement);
        const field = await page.findByRole('combobox');
        await waitFor(() => expect(field).toHaveFocus());
        // Down to Projects, then typing: the first match is chosen again.
        await userEvent.keyboard('{ArrowDown}');
        await userEvent.type(field, 'o');
        await userEvent.keyboard('{Enter}');
        await expect(args.onOpen).toHaveBeenCalledWith('overview');
    },
};

export const NothingFound: Story = {
    play: async ({ canvasElement }) => {
        const page = body(canvasElement);
        const field = await page.findByRole('combobox');
        await userEvent.type(field, 'zzz');
        await expect(await page.findByText('Nothing found.')).toBeVisible();
    },
};

export const WithContext: Story = {
    args: { context: 'On #128 Fix the login' },
    play: async ({ canvasElement }) => {
        const page = body(canvasElement);
        await expect(
            await page.findByText('On #128 Fix the login'),
        ).toBeVisible();
    },
};

export const EscapeCloses: Story = {
    play: async ({ canvasElement }) => {
        const page = body(canvasElement);
        await page.findByRole('combobox');
        await userEvent.keyboard('{Escape}');
        await waitFor(() => expect(page.queryByRole('combobox')).toBeNull());
    },
};

/**
 * Tasks found: title, number and project, the description's excerpt with
 * its matches highlighted (text, the server's markers never shown), and a
 * discreet marker on a task that isn't open.
 */
export const FoundTasks: Story = {
    play: async ({ args, canvasElement }) => {
        const page = body(canvasElement);
        const open = await page.findByRole('option', {
            name: /Deploy the website/,
        });
        await expect(open).toHaveTextContent('#128 · Website');
        await expect(
            open.querySelector('[data-slot="command-palette-marker"]'),
        ).toBeNull();
        const excerpt = open.querySelector(
            '[data-slot="command-palette-excerpt"]',
        )!;
        await expect(excerpt).toHaveTextContent(
            'Before the deploy, check the staging build',
        );
        await expect(
            ['\u0002', '\u0003'].some((c) => excerpt.textContent?.includes(c)),
        ).toBe(false);
        await expect(
            [...excerpt.querySelectorAll('mark')].map((m) => m.textContent),
        ).toEqual(['deploy']);

        const done = page.getByRole('option', { name: /Deployment notes/ });
        await expect(done).toHaveTextContent('#97 · Docs');
        await expect(
            done.querySelector('[data-slot="command-palette-marker"]'),
        ).toHaveTextContent('Completed');
        await expect(
            done.querySelector('[data-slot="command-palette-excerpt"]'),
        ).toBeNull();

        await userEvent.click(done);
        await expect(args.onOpen).toHaveBeenCalledWith('task:97');
    },
    render: ({ onOpen }) => (
        <CommandPalette
            groups={[
                {
                    heading: 'Tasks',
                    id: 'tasks',
                    items: [
                        {
                            excerpt:
                                'Before the \u0002deploy\u0003, check the staging build',
                            icon: SquareCheckBig,
                            id: 'tasks:t1',
                            label: 'Deploy the website',
                            meta: '#128 · Website',
                            onSelect: () => onOpen('task:128'),
                        },
                        {
                            icon: SquareCheckBig,
                            id: 'tasks:t2',
                            label: 'Deployment notes',
                            marker: 'Completed',
                            meta: '#97 · Docs',
                            onSelect: () => onOpen('task:97'),
                        },
                    ],
                },
            ]}
            open
            query="#deplo"
            scope={[]}
            onBack={() => undefined}
            onOpenChange={() => undefined}
            onQueryChange={() => undefined}
        />
    ),
};
