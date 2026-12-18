import type { ProjectsSwitchStatusesOutput } from '@busypeople/server/client/api';
import { ProjectStatusesSwitchDialog } from '@busypeople/ui/components/project-statuses-change';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';

const preview = (
    statuses: ProjectsSwitchStatusesOutput['statuses'],
): ProjectsSwitchStatusesOutput => ({
    project: {} as ProjectsSwitchStatusesOutput['project'],
    statuses,
});

const meta: Meta<typeof ProjectStatusesSwitchDialog> = {
    args: {
        group: 'Platform',
        inherit: true,
        loadPreview: fn(() =>
            Promise.resolve(
                preview({
                    boards_reset: [],
                    kind: 'replaced',
                    removed: ['Doing'],
                    tasks_reset: 3,
                }),
            ),
        ),
        onConfirm: fn(() => Promise.resolve()),
        onOpenChange: fn(),
    },
    component: ProjectStatusesSwitchDialog,
    title: 'UI/ProjectStatusesSwitchDialog',
};

export default meta;
type Story = StoryObj<typeof ProjectStatusesSwitchDialog>;

/** To the group's statuses: the project's own replaced. */
export const ToGroup: Story = {
    play: async ({ args, canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        const dialog = await body.findByRole('alertdialog');
        await expect(dialog).toHaveTextContent(
            'Use the statuses of “Platform”?',
        );
        await waitFor(() => expect(dialog).toHaveTextContent('Removed: Doing'));
        await expect(dialog).toHaveTextContent('3 tasks go back to Todo.');
        await expect(args.loadPreview).toHaveBeenCalledOnce();
        await userEvent.click(
            within(dialog).getByRole('button', {
                name: 'Use the group’s statuses',
            }),
        );
        await expect(args.onConfirm).toHaveBeenCalledOnce();
        await waitFor(() =>
            expect(args.onOpenChange).toHaveBeenCalledWith(false),
        );
    },
};

/** To its own statuses: a copy of the group's, no task changes. */
export const ToOwn: Story = {
    args: {
        inherit: false,
        loadPreview: fn(() =>
            Promise.resolve(
                preview({
                    boards_reset: [],
                    kind: 'copied',
                    removed: [],
                    tasks_reset: 0,
                }),
            ),
        ),
    },
    play: async ({ canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        const dialog = await body.findByRole('alertdialog');
        await expect(dialog).toHaveTextContent(
            'Use the project’s own statuses?',
        );
        await waitFor(() =>
            expect(dialog).toHaveTextContent(
                'The project keeps a copy of the group’s statuses as its own. No task changes status.',
            ),
        );
    },
};

/** Nothing to change. */
export const NothingChanges: Story = {
    args: { loadPreview: fn(() => Promise.resolve(preview(null))) },
    play: async ({ canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        const dialog = await body.findByRole('alertdialog');
        await waitFor(() =>
            expect(dialog).toHaveTextContent('Nothing changes.'),
        );
    },
};

/** The switch failed: said, the dialog stays open. */
export const SwitchFailed: Story = {
    args: { onConfirm: fn(() => Promise.reject(new Error('no'))) },
    play: async ({ args, canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        const dialog = await body.findByRole('alertdialog');
        const confirm = within(dialog).getByRole('button', {
            name: 'Use the group’s statuses',
        });
        await waitFor(() => expect(confirm).toBeEnabled());
        await userEvent.click(confirm);
        await waitFor(() =>
            expect(dialog).toHaveTextContent(
                'The statuses could not be changed. Try again.',
            ),
        );
        await expect(args.onOpenChange).not.toHaveBeenCalled();
    },
};
