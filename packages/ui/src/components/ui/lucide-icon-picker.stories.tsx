import { LucideIconPicker } from '@busypeople/ui/components/lucide-icon-picker';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';

const meta: Meta<typeof LucideIconPicker> = {
    args: {
        onValueChange: fn(),
    },
    component: LucideIconPicker,
    tags: ['autodocs'],
    title: 'UI/LucideIconPicker',
};

export default meta;
type Story = StoryObj<typeof LucideIconPicker>;

export const Default: Story = {
    play: async function ({ canvas }) {
        const trigger = canvas.getByRole('button');

        await expect(trigger).toBeInTheDocument();
        await expect(trigger).toHaveTextContent('Pick an icon');
    },
};

export const WithValue: Story = {
    args: { value: 'folder' },
    play: async function ({ canvas }) {
        const trigger = canvas.getByRole('button');

        await expect(trigger).toHaveTextContent('folder');
    },
};

export const OpensOnClick: Story = {
    play: async function ({ canvas, canvasElement }) {
        const trigger = canvas.getByRole('button');
        const body = within(canvasElement.ownerDocument.body);

        await userEvent.click(trigger);
        await waitFor(() => {
            expect(
                body.getByPlaceholderText('Search icons...'),
            ).toBeInTheDocument();
        });
        // The grid only renders the first page of icons, so assert that it is
        // populated rather than looking for a specific (possibly off-page) name.
        await expect(
            canvasElement.ownerDocument.querySelectorAll(
                '[data-slot="lucide-icon-picker-item"]',
            ).length,
        ).toBeGreaterThan(0);
    },
};

export const Search: Story = {
    play: async function ({ canvas, canvasElement }) {
        const trigger = canvas.getByRole('button');
        const body = within(canvasElement.ownerDocument.body);

        await userEvent.click(trigger);

        const search = await waitFor(() =>
            body.getByPlaceholderText('Search icons...'),
        );

        await userEvent.type(search, 'folder');

        await waitFor(() => {
            const items = body
                .getAllByRole('button')
                .filter((b) =>
                    (b.getAttribute('aria-label') ?? '').includes('folder'),
                );

            expect(items.length).toBeGreaterThan(0);
            for (const item of items) {
                expect(item.getAttribute('aria-label')).toContain('folder');
            }
        });
    },
};

export const SelectIcon: Story = {
    play: async function ({ args, canvas, canvasElement }) {
        const trigger = canvas.getByRole('button');
        const body = within(canvasElement.ownerDocument.body);

        await userEvent.click(trigger);

        // `folder` is past the first rendered page, so search to bring it into
        // view before selecting it.
        const search = await waitFor(() =>
            body.getByPlaceholderText('Search icons...'),
        );
        await userEvent.type(search, 'folder');

        const folder = await waitFor(() =>
            body.getByRole('button', { name: 'folder' }),
        );

        await userEvent.click(folder);

        await expect(args.onValueChange).toHaveBeenCalledWith('folder');
        await waitFor(() => {
            expect(
                body.queryByPlaceholderText('Search icons...'),
            ).not.toBeInTheDocument();
        });
    },
};

export const ClearSelection: Story = {
    args: { value: 'folder' },
    play: async function ({ args, canvas, canvasElement }) {
        const trigger = canvas.getByRole('button');
        const body = within(canvasElement.ownerDocument.body);

        await userEvent.click(trigger);

        const clear = await waitFor(() =>
            body.getByRole('button', { name: 'Clear icon' }),
        );

        await userEvent.click(clear);

        await expect(args.onValueChange).toHaveBeenCalledWith(undefined);
    },
};

export const EmptySearch: Story = {
    play: async function ({ canvas, canvasElement }) {
        const trigger = canvas.getByRole('button');
        const body = within(canvasElement.ownerDocument.body);

        await userEvent.click(trigger);

        const search = await waitFor(() =>
            body.getByPlaceholderText('Search icons...'),
        );

        await userEvent.type(search, 'definitely-not-a-real-icon-name-xyz');

        await waitFor(() => {
            expect(body.getByText('No icons found.')).toBeInTheDocument();
        });
    },
};

export const Disabled: Story = {
    args: { disabled: true },
    play: async function ({ canvas }) {
        const trigger = canvas.getByRole('button');

        await expect(trigger).toBeDisabled();
    },
};

export const Invalid: Story = {
    args: { invalid: true },
    play: async function ({ canvas }) {
        const trigger = canvas.getByRole('button');

        await expect(trigger).toHaveAttribute('aria-invalid', 'true');
    },
};
