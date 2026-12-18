import * as React from 'react';

import type { ProjectsApi } from '@busypeople/server/client/api';
import { Button } from '@busypeople/ui/components/button';
import { SprintPopover } from '@busypeople/ui/components/sprint-popover';
import APIContext from '@busypeople/ui/hooks/api/context';
import apiDefault from '@busypeople/ui/hooks/api/default';
import WorkspaceContext, {
    type Workspace,
} from '@busypeople/ui/hooks/workspace/context';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, within } from 'storybook/test';

const api = {
    ...apiDefault,
    projects: {
        projectsIdSprintsSprintGet: () =>
            Promise.resolve({
                data: {
                    closed: false,
                    current: true,
                    done_tasks_count: 3,
                    end_date: '2026-12-14',
                    number: 3,
                    start_date: '2026-12-01',
                    tasks_count: 9,
                },
            }),
        projectsIdTasksGet: () =>
            Promise.resolve({
                data: {
                    list: [1, 2, 3, 4, 5].map((n) => ({
                        id: `t${n}`,
                        name: `Task ${n}`,
                        number: n,
                    })),
                },
                headers: { 'content-range': 'items 0-4/6' },
            }),
    } as unknown as ProjectsApi,
};

/** A button opening the popup next to it. */
function Harness() {
    const [anchor, setAnchor] = React.useState<HTMLElement | null>(null);
    return (
        <APIContext.Provider value={api}>
            <WorkspaceContext.Provider
                value={{ ready: true, workspace: { id: 'w1' } as Workspace }}
            >
                <Button
                    type="button"
                    onClick={(e) => setAnchor(e.currentTarget)}
                >
                    Sprint 3
                </Button>
                {anchor && (
                    <SprintPopover
                        anchor={anchor}
                        name="Launch"
                        number={3}
                        open
                        project="p1"
                        tasksHref="/projects/web/tasks?sprint=3"
                        onOpenChange={(open) => !open && setAnchor(null)}
                    />
                )}
            </WorkspaceContext.Provider>
        </APIContext.Provider>
    );
}

const meta: Meta<typeof Harness> = {
    component: Harness,
    title: 'UI/SprintPopover',
};

export default meta;
type Story = StoryObj<typeof Harness>;

/**
 * Its dates and state, how far it is, its first open tasks, and all its
 * tasks in the list.
 */
export const CurrentSprint: Story = {
    play: async ({ canvas, canvasElement }) => {
        await userEvent.click(canvas.getByRole('button', { name: 'Sprint 3' }));
        const body = within(canvasElement.ownerDocument.body);
        const card = within(
            (await body.findByText('Open tasks')).closest(
                '[data-slot="sprint-popover"]',
            ) as HTMLElement,
        );
        await expect(card.getByText('Current')).toBeInTheDocument();
        await expect(card.getByText(/Launch/)).toBeInTheDocument();
        await expect(
            card.getByRole('progressbar', { name: '3 of 9 tasks done' }),
        ).toHaveAttribute('aria-valuenow', '33');
        await expect(card.getAllByRole('listitem')).toHaveLength(5);
        await expect(card.getByText('and 1 more open')).toBeInTheDocument();
        await expect(
            card.getByRole('link', { name: 'See all 9 tasks' }),
        ).toHaveAttribute('href', '/projects/web/tasks?sprint=3');
    },
};
