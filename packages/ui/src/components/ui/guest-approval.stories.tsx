import { GuestApproval } from '@busypeople/ui/components/guest-approval';
import type { IGuestDecisionRefusal } from '@busypeople/ui/hooks/guests/use-page';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor } from 'storybook/test';

const decided = (decision: string, version = 1) => ({
    created_at: '2026-12-17T10:00:00Z',
    decision,
    note: 'Add the prices',
    version,
});

const meta: Meta<typeof GuestApproval> = {
    args: {
        onDecide: fn(async () => null),
        page: { approval: null, can_approve: true, version: 1 },
    },
    component: GuestApproval,
    title: 'UI/GuestApproval',
};

export default meta;
type Story = StoryObj<typeof GuestApproval>;

/** The note is needed to request changes, not to approve. */
export const NoteNeeded: Story = {
    play: async ({ args, canvas }) => {
        const note = canvas.getByLabelText('Note');
        const request = canvas.getByRole('button', { name: 'Request changes' });
        await userEvent.type(note, '   ');
        await userEvent.click(request);
        await expect(
            await canvas.findByText('Tell what should change.'),
        ).toBeVisible();
        await expect(note).toHaveFocus();
        await expect(note).toHaveAttribute('aria-invalid', 'true');
        await expect(args.onDecide).not.toHaveBeenCalled();

        await userEvent.click(
            canvas.getByRole('button', { name: 'Approve this page' }),
        );
        await waitFor(() =>
            expect(args.onDecide).toHaveBeenCalledWith('approved', null),
        );
        await expect(args.onDecide).toHaveBeenCalledOnce();
        await expect(canvas.queryByText('Tell what should change.')).toBeNull();
    },
};

/** Sent once, the button pressed the only one shown busy. */
export const Sending: Story = {
    args: {
        onDecide: fn(() => new Promise<null>(() => undefined)),
    },
    play: async ({ args, canvas }) => {
        await userEvent.type(canvas.getByLabelText('Note'), 'Add the prices');
        const approve = canvas.getByRole('button', {
            name: 'Approve this page',
        });
        const request = canvas.getByRole('button', { name: 'Request changes' });
        await userEvent.dblClick(request, { pointerEventsCheck: 0 });
        await waitFor(() =>
            expect(request).toHaveAttribute('aria-busy', 'true'),
        );
        await expect(request).toBeDisabled();
        await expect(approve).toBeDisabled();
        await expect(approve).not.toHaveAttribute('aria-busy');
        await expect(args.onDecide).toHaveBeenCalledOnce();
        await expect(args.onDecide).toHaveBeenCalledWith(
            'changes_requested',
            'Add the prices',
        );
    },
};

/** What the server says of the note shows on the field. */
export const NoteRefused: Story = {
    args: {
        onDecide: fn(async (): Promise<IGuestDecisionRefusal> => ({
            failure: 'failed',
            note: 'enter a note of up to 1000 characters',
        })),
    },
    play: async ({ canvas }) => {
        const note = canvas.getByLabelText('Note');
        await userEvent.type(note, 'Too long');
        await userEvent.click(
            canvas.getByRole('button', { name: 'Request changes' }),
        );
        await expect(
            await canvas.findByText('enter a note of up to 1000 characters'),
        ).toBeVisible();
        await waitFor(() => expect(note).toHaveFocus());
        await expect(note).toHaveValue('Too long');
        await expect(canvas.queryByText(/could not be sent/)).toBeNull();
    },
};

/** Changes requested: said, with the note, and not as an error. */
export const ChangesRequested: Story = {
    args: {
        page: {
            approval: decided('changes_requested'),
            can_approve: true,
            version: 1,
        },
    },
    play: async ({ canvas }) => {
        await expect(
            canvas.getByText(/^You requested changes on Dec 17, 2026/),
        ).toBeVisible();
        await expect(canvas.getByText('Add the prices')).toBeVisible();
        await expect(canvas.queryByText(/You approved/)).toBeNull();
    },
};

/** An earlier version was decided on: said as it was decided. */
export const EarlierVersion: Story = {
    args: {
        page: {
            approval: decided('changes_requested'),
            can_approve: true,
            version: 2,
        },
    },
    play: async ({ canvas }) => {
        await expect(
            canvas.getByText(
                /^You requested changes on an earlier version of this page/,
            ),
        ).toBeVisible();
        await expect(canvas.getByLabelText('Note')).toHaveValue('');
    },
};

/** May not decide: their decision only, if they made one. */
export const CannotDecide: Story = {
    args: {
        page: {
            approval: decided('changes_requested'),
            can_approve: false,
            version: 1,
        },
    },
    play: async ({ canvas }) => {
        await expect(
            canvas.getByText(/^You requested changes on/),
        ).toBeVisible();
        await expect(canvas.queryByRole('button')).toBeNull();
    },
};

/** May not decide, and never did: nothing. */
export const Nothing: Story = {
    args: { page: { approval: null, can_approve: false, version: 1 } },
    play: async ({ canvas }) => {
        await expect(canvas.queryByRole('region')).toBeNull();
    },
};
