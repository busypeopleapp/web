import type {
    ProjectsApi,
    ProjectsPostTaskInput,
} from '@busypeople/server/client/api';
import { PageDecision } from '@busypeople/ui/components/page-decision';
import { TooltipProvider } from '@busypeople/ui/components/tooltip';
import APIContext from '@busypeople/ui/hooks/api/context';
import apiDefault from '@busypeople/ui/hooks/api/default';
import ReferencesContext from '@busypeople/ui/hooks/references/context';
import referencesDefault from '@busypeople/ui/hooks/references/default';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';

const GUEST = { email: 'joe@example.com', id: 'g1', name: 'Joe' };
const NOTE = 'Add the prices\nThen check the dates with the team.';

/** Told of each task created. */
const created = fn(
    async (_w: string, _project: string, _input: ProjectsPostTaskInput) => ({
        data: { id: 't1' },
    }),
);

const API = {
    ...apiDefault,
    projects: {
        projectsIdTasksPost: created,
        projectsMyGet: async () => ({
            data: {
                list: [
                    { id: 'p1', name: 'Website' },
                    { id: 'p2', name: 'Événements' },
                    {
                        archived_at: '2026-01-01T00:00:00Z',
                        id: 'p3',
                        name: 'Old',
                    },
                ],
            },
        }),
    } as unknown as ProjectsApi,
};

const REFERENCES = {
    ...referencesDefault,
    active: true,
    get: (kind: string, id: string) =>
        kind === 'task'
            ? { id, name: 'Add the prices', number: 42 }
            : undefined,
} as unknown as typeof referencesDefault;

const meta: Meta<typeof PageDecision> = {
    args: {
        canMakeTask: true,
        decision: {
            created_at: '2026-12-17T10:00:00Z',
            decision: 'changes_requested',
            guest: GUEST,
            note: NOTE,
            user: null,
            version: 4,
        },
        page: { id: 'd1', name: 'Contract', project: 'p1' },
        workspaceId: 'w1',
    },
    beforeEach: () => {
        created.mockClear();
    },
    component: PageDecision,
    decorators: [
        (Story) => (
            <APIContext.Provider value={API}>
                <ReferencesContext.Provider value={REFERENCES}>
                    <TooltipProvider>
                        <Story />
                    </TooltipProvider>
                </ReferencesContext.Provider>
            </APIContext.Provider>
        ),
    ],
    title: 'UI/PageDecision',
};

export default meta;
type Story = StoryObj<typeof PageDecision>;

/** Opens the decision: its popup. */
async function open(canvasElement: HTMLElement) {
    await userEvent.click(within(canvasElement).getByRole('button'));
    const body = within(canvasElement.ownerDocument.body);
    return { body, dialog: within(await body.findByRole('dialog')) };
}

/** On hover: who and what only, a guest said external. */
export const ShortTooltip: Story = {
    play: async ({ canvas, canvasElement }) => {
        await expect(canvas.getByLabelText('Changes requested')).toBeVisible();
        await userEvent.tab();
        const tooltip = await within(
            canvasElement.ownerDocument.body,
        ).findByRole('tooltip');
        await expect(tooltip).toHaveTextContent(
            /^Joe \(external\) asked for changes$/,
        );
    },
};

/** On a click: who they are and their whole message. */
export const GuestChangesRequested: Story = {
    play: async ({ canvasElement }) => {
        const { dialog } = await open(canvasElement);
        await expect(
            dialog.getByRole('heading', { name: 'Changes requested' }),
        ).toBeInTheDocument();
        await expect(dialog.getByText('Joe')).toBeInTheDocument();
        await expect(dialog.getByText('External')).toBeInTheDocument();
        await expect(dialog.getByText('joe@example.com')).toBeInTheDocument();
        await expect(
            dialog.getByText(/Then check the dates with the team/),
        ).toBeInTheDocument();
        await expect(dialog.getByText(/^Version 4, on /)).toBeInTheDocument();
    },
};

/**
 * Made a task: in the page's project unless another is picked, by a part of
 * its name, accents aside.
 */
export const MakesATask: Story = {
    play: async ({ canvasElement }) => {
        const { body, dialog } = await open(canvasElement);
        await userEvent.click(
            dialog.getByRole('button', { name: 'Make it a task' }),
        );
        await expect(dialog.getByLabelText('Task')).toHaveValue(
            'Add the prices',
        );
        const project = dialog.getByLabelText('Project');
        await waitFor(() => expect(project).toHaveTextContent('Website'));

        await userEvent.click(project);
        const search = await body.findByRole('combobox', {
            name: 'Search projects',
        });
        await expect(body.getAllByRole('option')).toHaveLength(2);
        await userEvent.type(search, 'even');
        await expect(body.getAllByRole('option')).toHaveLength(1);
        await userEvent.keyboard('{Enter}');
        await waitFor(() => expect(project).toHaveTextContent('Événements'));
        await expect(created).not.toHaveBeenCalled();

        await userEvent.click(
            await body.findByRole('button', { name: 'Create the task' }),
        );
        await expect(
            await dialog.findByText('Task created:'),
        ).toBeInTheDocument();
        await expect(created).toHaveBeenCalledOnce();
        const [workspace, picked, input] = created.mock.calls[0];
        await expect([workspace, picked, input.name]).toEqual([
            'w1',
            'p2',
            'Add the prices',
        ]);
        const description = JSON.stringify(input.description);
        await expect(description).toContain(
            'Joe asked for changes to this page:',
        );
        await expect(description).toContain('"document":"d1"');
        await expect(description).toContain('Then check the dates');
        await expect(
            dialog.queryByRole('button', { name: 'Make it a task' }),
        ).toBeNull();
    },
};

/** A page of no project, or of one that isn't theirs: to pick first. */
export const ProjectNeeded: Story = {
    args: { page: { id: 'd1', name: 'Contract', project: 'not-mine' } },
    play: async ({ canvasElement }) => {
        const { body, dialog } = await open(canvasElement);
        await userEvent.click(
            dialog.getByRole('button', { name: 'Make it a task' }),
        );
        await userEvent.click(
            dialog.getByRole('button', { name: 'Create the task' }),
        );
        const project = dialog.getByLabelText('Project');
        await waitFor(() =>
            expect(project).toHaveAttribute('aria-invalid', 'true'),
        );
        await expect(created).not.toHaveBeenCalled();

        await userEvent.click(project);
        await userEvent.type(
            await body.findByRole('combobox', { name: 'Search projects' }),
            'nothing',
        );
        await expect(
            await body.findByText('No project found.'),
        ).toBeInTheDocument();
    },
};

/** A read-only workspace: the message, and no task. */
export const ReadOnly: Story = {
    args: { canMakeTask: false },
    play: async ({ canvasElement }) => {
        const { dialog } = await open(canvasElement);
        await expect(dialog.getByText(/Add the prices/)).toBeInTheDocument();
        await expect(
            dialog.queryByRole('button', { name: 'Make it a task' }),
        ).toBeNull();
    },
};

/** An approval, without a note: no task to make of it. */
export const GuestApproved: Story = {
    args: {
        decision: {
            created_at: '2026-12-17T10:00:00Z',
            decision: 'approved',
            guest: GUEST,
            note: null,
            user: null,
            version: 4,
        },
    },
    play: async ({ canvas, canvasElement }) => {
        await expect(canvas.getByLabelText('Approved')).toBeVisible();
        const { dialog } = await open(canvasElement);
        await expect(dialog.getByText('No message.')).toBeInTheDocument();
        await expect(
            dialog.queryByRole('button', { name: 'Make it a task' }),
        ).toBeNull();
    },
};
