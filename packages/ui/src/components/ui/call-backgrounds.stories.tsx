import { CallBackgrounds } from '@busypeople/ui/components/call-backgrounds';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';

// A 1×1 PNG, as a built-in image.
const PIXEL =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

const custom = {
    adding: false,
    canAdd: true,
    error: null,
    loading: false,
    mine: [{ id: 'm1', name: 'My office', shared: false }],
    onAdd: fn(),
    onDelete: fn(),
    onShare: fn(),
    shared: [
        { id: 's1', name: 'Team photo', ownerName: 'Alice', shared: true },
    ],
};

const meta: Meta<typeof CallBackgrounds> = {
    args: {
        builtins: [{ id: 'calm', label: 'Calm', url: PIXEL }],
        onSelect: fn(),
        selected: { kind: 'none' },
    },
    component: CallBackgrounds,
    decorators: [
        (Story) => (
            <div style={{ width: 320 }}>
                <Story />
            </div>
        ),
    ],
    title: 'UI/CallBackgrounds',
};

export default meta;
type Story = StoryObj<typeof CallBackgrounds>;

/** Blur and built-in only (custom ones off): picking says which. */
export const BlurAndBuiltIn: Story = {
    play: async ({ args, canvas }) => {
        await expect(
            canvas.getByRole('button', { name: 'No effect' }),
        ).toHaveAttribute('aria-pressed', 'true');
        await userEvent.click(
            canvas.getByRole('button', { name: 'Strong blur' }),
        );
        await expect(args.onSelect).toHaveBeenCalledWith({
            kind: 'blur',
            level: 3,
        });
        await userEvent.click(canvas.getByRole('button', { name: 'Calm' }));
        await expect(args.onSelect).toHaveBeenCalledWith({
            id: 'calm',
            kind: 'builtin',
        });
        await expect(canvas.queryByText('Mine')).toBeNull();
    },
};

/**
 * Custom ones: the workspace's (with whose), the user's own (shared or
 * not, deleted after a confirmation), and adding an image.
 */
export const Custom: Story = {
    args: { custom, selected: { id: 'm1', kind: 'custom' } },
    play: async ({ args, canvas, canvasElement }) => {
        await expect(canvas.getByText('Alice')).toBeInTheDocument();
        await expect(
            canvas.getByRole('button', { name: 'My office' }),
        ).toHaveAttribute('aria-pressed', 'true');
        // Not a workspace admin: nobody else's to remove.
        await expect(
            canvas.queryByRole('button', { name: 'Remove from the workspace' }),
        ).toBeNull();
        await userEvent.click(
            canvas.getByRole('button', { name: 'Share with the workspace' }),
        );
        await expect(args.custom!.onShare).toHaveBeenCalledWith('m1', true);
        await userEvent.click(canvas.getByRole('button', { name: 'Delete' }));
        await userEvent.click(
            await within(canvasElement.ownerDocument.body).findByRole(
                'button',
                {
                    name: 'Confirm',
                },
            ),
        );
        await expect(args.custom!.onDelete).toHaveBeenCalledWith('m1');
        const input =
            canvasElement.querySelector<HTMLInputElement>(
                'input[type="file"]',
            )!;
        const image = new File(['x'], 'beach.png', { type: 'image/png' });
        await userEvent.upload(input, image);
        await waitFor(() =>
            expect(args.custom!.onAdd).toHaveBeenCalledWith(image),
        );
    },
};

/** A workspace admin removes someone's shared background. */
export const AdminRemoves: Story = {
    args: { custom: { ...custom, onRemove: fn() } },
    play: async ({ args, canvas, canvasElement }) => {
        await userEvent.click(
            canvas.getByRole('button', { name: 'Remove from the workspace' }),
        );
        await userEvent.click(
            await within(canvasElement.ownerDocument.body).findByRole(
                'button',
                {
                    name: 'Confirm',
                },
            ),
        );
        await expect(args.custom!.onRemove).toHaveBeenCalledWith('s1');
    },
};

/** At the limit, no adding; a failure and an effect that can't run, said. */
export const LimitAndErrors: Story = {
    args: {
        custom: {
            ...custom,
            canAdd: false,
            error: 'You have 5 backgrounds already.',
        },
        failed: true,
    },
    play: async ({ canvas }) => {
        await expect(
            canvas.queryByRole('button', { name: 'Add an image' }),
        ).toBeNull();
        await expect(canvas.getByRole('alert')).toHaveTextContent(
            'You have 5 backgrounds already.',
        );
        await expect(
            canvas.getByText(/Backgrounds can’t run in this browser/),
        ).toBeInTheDocument();
    },
};

/** Centering on the face: a switch above the backgrounds. */
export const Centered: Story = {
    args: { centered: false, onCentered: fn() },
    play: async ({ args, canvas }) => {
        const toggle = canvas.getByRole('switch', {
            name: 'Center on my face',
        });
        await expect(toggle).not.toBeChecked();
        await userEvent.click(toggle);
        await expect(args.onCentered).toHaveBeenCalledWith(true);
    },
};
