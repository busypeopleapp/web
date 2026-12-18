import * as React from 'react';

import { ColorPicker } from '@busypeople/ui/components/color-picker';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent } from 'storybook/test';

const meta: Meta<typeof ColorPicker> = {
    args: {
        onValueChange: fn(),
    },
    component: ColorPicker,
    tags: ['autodocs'],
    title: 'UI/ColorPicker',
};

export default meta;
type Story = StoryObj<typeof ColorPicker>;

export const Default: Story = {
    play: async function ({ canvas }) {
        const text = canvas.getByPlaceholderText('#hex');

        await expect(text).toBeInTheDocument();
        await expect(text).toHaveValue('');
    },
};

export const WithValue: Story = {
    args: { value: '#abcdef' },
    play: async function ({ canvas, canvasElement }) {
        const text = canvas.getByPlaceholderText('#hex');

        await expect(text).toHaveValue('#abcdef');

        const swatch = canvasElement.querySelector(
            '[data-slot="color-picker-swatch"]',
        );

        await expect(swatch).not.toBeNull();
        await expect((swatch as HTMLElement).style.backgroundColor).not.toBe(
            '',
        );
    },
};

export const TypingHexEmitsChange: Story = {
    play: async function ({ args, canvas }) {
        const text = canvas.getByPlaceholderText('#hex');

        await userEvent.type(text, '#0a0');

        await expect(args.onValueChange).toHaveBeenCalledWith('#');
        await expect(args.onValueChange).toHaveBeenLastCalledWith('#0a0');
    },
    // `ColorPicker` is fully controlled, so the story wires `value` to local
    // state; otherwise the input stays pinned to its initial value and each
    // keystroke would emit a single character instead of the accumulated hex.
    render: function Render(args) {
        const [value, setValue] = React.useState('');
        return (
            <ColorPicker
                {...args}
                value={value}
                onValueChange={(next) => {
                    setValue(next);
                    args.onValueChange?.(next);
                }}
            />
        );
    },
};

export const ClearButton: Story = {
    args: { value: '#abcdef' },
    play: async function ({ args, canvas }) {
        const clear = canvas.getByRole('button', { name: 'Clear color' });

        await userEvent.click(clear);

        await expect(args.onValueChange).toHaveBeenCalledWith('');
    },
};

export const NoClearWhenEmpty: Story = {
    play: async function ({ canvas }) {
        await expect(
            canvas.queryByRole('button', { name: 'Clear color' }),
        ).toBeNull();
    },
};

export const Disabled: Story = {
    args: { disabled: true, value: '#123456' },
    play: async function ({ canvas }) {
        const text = canvas.getByPlaceholderText('#hex');

        await expect(text).toBeDisabled();
        await expect(
            canvas.queryByRole('button', { name: 'Clear color' }),
        ).toBeNull();
    },
};
