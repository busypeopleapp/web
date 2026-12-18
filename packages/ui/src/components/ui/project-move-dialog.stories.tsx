import type { ProjectsMoveOutput } from '@busypeople/server/client/api';
import { ProjectMoveDialog } from '@busypeople/ui/components/project-move-dialog';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';

const person = (id: string, first: string, admin = false) => ({
    email: `${first.toLowerCase()}@example.com`,
    first_name: first,
    is_admin: admin,
    last_name: 'Doe',
    picture: null,
    position: null,
    user_id: id,
});

const preview = (
    changes: Partial<ProjectsMoveOutput> = {},
): ProjectsMoveOutput => ({
    admins_gained: [],
    admins_lost: [],
    categories: [],
    conflicts: [],
    members_gained: [],
    members_lost: [],
    project: {} as ProjectsMoveOutput['project'],
    self_loses_access: false,
    self_loses_admin: false,
    statuses: null,
    ...changes,
});

const meta: Meta<typeof ProjectMoveDialog> = {
    args: {
        loadPreview: fn(() =>
            Promise.resolve(
                preview({
                    admins_gained: [person('u3', 'Cleo')],
                    members_gained: [person('u1', 'Ada', true)],
                    members_lost: [person('u2', 'Bob')],
                }),
            ),
        ),
        move: { from: 'Clients', to: 'Internal' },
        onConfirm: fn(() => Promise.resolve()),
        onOpenChange: fn(),
    },
    component: ProjectMoveDialog,
    title: 'UI/ProjectMoveDialog',
};

export default meta;
type Story = StoryObj<typeof ProjectMoveDialog>;

/** Into another group: who joins and leaves, the boards released. */
export const IntoGroup: Story = {
    play: async ({ args, canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        const dialog = await body.findByRole('alertdialog');
        await expect(dialog).toHaveTextContent(
            'Move the project into “Internal”?',
        );
        await waitFor(() =>
            expect(dialog).toHaveTextContent('Joining the project'),
        );
        await expect(dialog).toHaveTextContent('Ada Doe');
        await expect(dialog).toHaveTextContent('Leaving the project');
        await expect(dialog).toHaveTextContent('Bob Doe');
        await expect(dialog).toHaveTextContent('Becoming admins');
        await expect(dialog).toHaveTextContent(
            'their private boards are deleted',
        );
        await expect(args.loadPreview).toHaveBeenCalledOnce();
        await userEvent.click(
            within(dialog).getByRole('button', { name: 'Move the project' }),
        );
        await expect(args.onConfirm).toHaveBeenCalledOnce();
        await waitFor(() =>
            expect(args.onOpenChange).toHaveBeenCalledWith(false),
        );
    },
};

/** Out of its group, the caller losing their access: a warning. */
export const OutLosingAccess: Story = {
    args: {
        loadPreview: fn(() =>
            Promise.resolve(
                preview({
                    members_lost: [person('u2', 'Bob', true)],
                    self_loses_access: true,
                    self_loses_admin: true,
                }),
            ),
        ),
        move: { from: 'Clients', to: null },
    },
    play: async ({ canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        const dialog = await body.findByRole('alertdialog');
        await expect(dialog).toHaveTextContent(
            'Take the project out of “Clients”?',
        );
        await waitFor(() =>
            expect(dialog).toHaveTextContent(
                'You will no longer be a member of this project.',
            ),
        );
        await expect(dialog).not.toHaveTextContent(
            'You will no longer be an admin',
        );
        await expect(dialog).toHaveTextContent('Admin');
        await expect(
            within(dialog).getByRole('button', { name: 'Take it out' }),
        ).toBeEnabled();
    },
};

/** Nothing changes for anyone. */
export const NobodyChanges: Story = {
    args: { loadPreview: fn(() => Promise.resolve(preview())) },
    play: async ({ canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        const dialog = await body.findByRole('alertdialog');
        await waitFor(() =>
            expect(dialog).toHaveTextContent(
                'Nobody joins or leaves the project.',
            ),
        );
    },
};

/** The preview failed: no move offered. */
export const PreviewFailed: Story = {
    args: { loadPreview: fn(() => Promise.reject(new Error('no'))) },
    play: async ({ canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        const dialog = await body.findByRole('alertdialog');
        await waitFor(() =>
            expect(dialog).toHaveTextContent(
                'What the move changes could not be checked.',
            ),
        );
        await expect(
            within(dialog).getByRole('button', { name: 'Move the project' }),
        ).toBeDisabled();
    },
};

/** The move failed: said in the dialog, which stays open. */
export const MoveFailed: Story = {
    args: { onConfirm: fn(() => Promise.reject(new Error('no'))) },
    play: async ({ args, canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        const dialog = await body.findByRole('alertdialog');
        const button = within(dialog).getByRole('button', {
            name: 'Move the project',
        });
        await waitFor(() => expect(button).toBeEnabled());
        await userEvent.click(button);
        await waitFor(() =>
            expect(dialog).toHaveTextContent(
                'The project could not be moved. Try again.',
            ),
        );
        await expect(args.onOpenChange).not.toHaveBeenCalled();
    },
};

/** The labels used: matched to the group's, or copied into the project. */
export const Labels: Story = {
    args: {
        loadPreview: fn(() =>
            Promise.resolve(
                preview({
                    categories: [
                        {
                            action: 'matched',
                            boards: 1,
                            id: 'c1',
                            name: 'client',
                            target: 'c9',
                            tasks: 12,
                        },
                        {
                            action: 'copied',
                            boards: 0,
                            id: 'c2',
                            name: 'phase',
                            target: null,
                            tasks: 1,
                        },
                    ],
                }),
            ),
        ),
    },
    play: async ({ canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        const dialog = await body.findByRole('alertdialog');
        await waitFor(() => expect(dialog).toHaveTextContent('client'));
        await expect(dialog).toHaveTextContent(
            'matched to the category of the same name in Internal',
        );
        await expect(dialog).toHaveTextContent('12 tasks, 1 board');
        await expect(dialog).toHaveTextContent('copied into the project');
        await expect(dialog).toHaveTextContent('1 task, 0 boards');
        await expect(dialog).toHaveTextContent(
            'Tasks, board filters and label history follow',
        );
        await expect(
            within(dialog).getByRole('button', { name: 'Move the project' }),
        ).toBeEnabled();
    },
};

/** Into a group: the project's statuses replaced by the group's. */
export const StatusesReplaced: Story = {
    args: {
        loadPreview: fn(() =>
            Promise.resolve(
                preview({
                    statuses: {
                        boards_reset: [{ id: 'b1', name: 'Sprint board' }],
                        kind: 'replaced',
                        removed: ['Doing', 'Review'],
                        tasks_reset: 12,
                    },
                }),
            ),
        ),
    },
    play: async ({ canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        const dialog = await body.findByRole('alertdialog');
        await waitFor(() =>
            expect(dialog).toHaveTextContent(
                'The project’s statuses are replaced by the group’s:',
            ),
        );
        await expect(dialog).toHaveTextContent('Removed: Doing, Review');
        await expect(dialog).toHaveTextContent('12 tasks go back to Todo.');
        await expect(dialog).toHaveTextContent(
            'This board shows every status again: Sprint board',
        );
    },
};

/** Out of its group: the project keeps a copy of the group's statuses. */
export const StatusesCopied: Story = {
    args: {
        loadPreview: fn(() =>
            Promise.resolve(
                preview({
                    statuses: {
                        boards_reset: [],
                        kind: 'copied',
                        removed: [],
                        tasks_reset: 0,
                    },
                }),
            ),
        ),
        move: { from: 'Clients', to: null },
    },
    play: async ({ canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        const dialog = await body.findByRole('alertdialog');
        await waitFor(() =>
            expect(dialog).toHaveTextContent(
                'The project keeps a copy of the group’s statuses as its own. No task changes status.',
            ),
        );
    },
};

/** Label conflicts: each with its fix, no move until checked again. */
export const Conflicts: Story = {
    args: {
        loadPreview: fn(() =>
            Promise.resolve(
                preview({
                    conflicts: [
                        { code: 'category_name_used', names: ['client'] },
                        { code: 'value_missing', names: ['phase::beta'] },
                    ],
                }),
            ),
        ),
    },
    play: async ({ args, canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        const dialog = await body.findByRole('alertdialog');
        await waitFor(() =>
            expect(dialog).toHaveTextContent(
                'The project’s labels conflict with the group’s',
            ),
        );
        await expect(dialog).toHaveTextContent(
            'Rename the project’s category, or merge it into another.',
        );
        await expect(dialog).toHaveTextContent('phase::beta');
        await expect(dialog).toHaveTextContent(
            'Add the missing values to the group’s category.',
        );
        await expect(
            within(dialog).getByRole('button', { name: 'Move the project' }),
        ).toBeDisabled();
        await userEvent.click(
            within(dialog).getByRole('button', { name: 'Check again' }),
        );
        await waitFor(() => expect(args.loadPreview).toHaveBeenCalledTimes(2));
    },
};

/** Conflicts found by the move itself (a race): shown, no move. */
export const ConflictsOnMove: Story = {
    args: {
        onConfirm: fn(() =>
            Promise.reject({
                isAxiosError: true,
                response: {
                    data: {
                        data: {
                            conflicts: [
                                { code: 'single_value', names: ['client'] },
                            ],
                        },
                        message: 'conflicts',
                        type: 'ProjectMoveConflicts',
                    },
                    status: 409,
                },
            }),
        ),
    },
    play: async ({ args, canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        const dialog = await body.findByRole('alertdialog');
        const button = within(dialog).getByRole('button', {
            name: 'Move the project',
        });
        await waitFor(() => expect(button).toBeEnabled());
        await userEvent.click(button);
        await waitFor(() =>
            expect(dialog).toHaveTextContent(
                'Let the group’s category take several values.',
            ),
        );
        await expect(button).toBeDisabled();
        await expect(dialog).not.toHaveTextContent(
            'The project could not be moved.',
        );
        await expect(args.onOpenChange).not.toHaveBeenCalled();
    },
};
