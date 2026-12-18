import {
    ToggleGroup,
    ToggleGroupItem,
} from '@busypeople/ui/components/toggle-group';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent } from 'storybook/test';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const meta: Meta<any> = {
    args: {
        onValueChange: fn(),
    },
    component: ToggleGroup,
    tags: ['autodocs'],
    title: 'UI/ToggleGroup',
};

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
    play: async function ({ canvas }) {
        const group = canvas.getByRole('radiogroup');

        await expect(group).toBeInTheDocument();
        await expect(group).toHaveAttribute('data-slot', 'toggle-group');
    },
    render: (args) => (
        <ToggleGroup {...args} type="single">
            <ToggleGroupItem value="a">A</ToggleGroupItem>
            <ToggleGroupItem value="b">B</ToggleGroupItem>
            <ToggleGroupItem value="c">C</ToggleGroupItem>
        </ToggleGroup>
    ),
};

export const WithDefaultValue: Story = {
    play: async function ({ canvas }) {
        const buttons = canvas.getAllByRole('radio');
        const active = buttons.find(
            (b) => b.getAttribute('data-state') === 'on',
        );

        await expect(active).toBeInTheDocument();
        await expect(active).toHaveTextContent('B');
    },
    render: (args) => (
        <ToggleGroup {...args} defaultValue="b" type="single">
            <ToggleGroupItem value="a">A</ToggleGroupItem>
            <ToggleGroupItem value="b">B</ToggleGroupItem>
            <ToggleGroupItem value="c">C</ToggleGroupItem>
        </ToggleGroup>
    ),
};

export const SingleSelect: Story = {
    play: async function ({ args, canvas }) {
        const buttons = canvas.getAllByRole('radio');

        await userEvent.click(buttons[2]);
        await expect(args.onValueChange).toHaveBeenCalledWith('c');
        await expect(buttons[2]).toHaveAttribute('data-state', 'on');
    },
    render: (args) => (
        <ToggleGroup {...args} type="single">
            <ToggleGroupItem value="a">A</ToggleGroupItem>
            <ToggleGroupItem value="b">B</ToggleGroupItem>
            <ToggleGroupItem value="c">C</ToggleGroupItem>
        </ToggleGroup>
    ),
};

export const Multiple: Story = {
    play: async function ({ args, canvas }) {
        const buttons = canvas.getAllByRole('button');

        await userEvent.click(buttons[0]);
        await userEvent.click(buttons[2]);

        await expect(buttons[0]).toHaveAttribute('data-state', 'on');
        await expect(buttons[1]).toHaveAttribute('data-state', 'off');
        await expect(buttons[2]).toHaveAttribute('data-state', 'on');
        await expect(args.onValueChange).toHaveBeenCalledTimes(2);
    },
    render: (args) => (
        <ToggleGroup {...args} type="multiple">
            <ToggleGroupItem value="a">A</ToggleGroupItem>
            <ToggleGroupItem value="b">B</ToggleGroupItem>
            <ToggleGroupItem value="c">C</ToggleGroupItem>
        </ToggleGroup>
    ),
};

export const Disabled: Story = {
    play: async function ({ canvas }) {
        const buttons = canvas.getAllByRole('radio');

        for (const button of buttons) {
            await expect(button).toBeDisabled();
        }
    },
    render: (args) => (
        <ToggleGroup {...args} disabled type="single">
            <ToggleGroupItem value="a">A</ToggleGroupItem>
            <ToggleGroupItem value="b">B</ToggleGroupItem>
        </ToggleGroup>
    ),
};
