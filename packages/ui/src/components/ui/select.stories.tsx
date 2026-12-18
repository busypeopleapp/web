import {
    Select,
    SelectContent,
    SelectGroup,
    SelectItem,
    SelectLabel,
    SelectSeparator,
    SelectTrigger,
    SelectValue,
} from '@busypeople/ui/components/select';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, within } from 'storybook/test';

const meta: Meta<typeof Select> = {
    args: {
        onValueChange: fn(),
    },
    component: Select,
    tags: ['autodocs'],
    title: 'UI/Select',
};

export default meta;
type Story = StoryObj<typeof Select>;

export const Default: Story = {
    play: async function ({ canvas }) {
        const trigger = canvas.getByRole('combobox');

        await expect(trigger).toBeInTheDocument();
        await expect(trigger).toHaveAttribute('data-slot', 'select-trigger');
    },
    render: (args) => (
        <Select {...args}>
            <SelectTrigger>
                <SelectValue placeholder="Select a fruit" />
            </SelectTrigger>
            <SelectContent>
                <SelectItem value="apple">Apple</SelectItem>
                <SelectItem value="banana">Banana</SelectItem>
                <SelectItem value="cherry">Cherry</SelectItem>
            </SelectContent>
        </Select>
    ),
};

export const WithValue: Story = {
    play: async function ({ canvas }) {
        const trigger = canvas.getByRole('combobox');

        await expect(trigger).toHaveTextContent('Banana');
    },
    render: (args) => (
        <Select defaultValue="banana" {...args}>
            <SelectTrigger>
                <SelectValue />
            </SelectTrigger>
            <SelectContent>
                <SelectItem value="apple">Apple</SelectItem>
                <SelectItem value="banana">Banana</SelectItem>
                <SelectItem value="cherry">Cherry</SelectItem>
            </SelectContent>
        </Select>
    ),
};

export const OpenAndSelect: Story = {
    play: async function ({ args, canvas, canvasElement }) {
        const trigger = canvas.getByRole('combobox');

        await userEvent.click(trigger);

        const body = within(canvasElement.ownerDocument.body);
        const cherry = body.getByText('Cherry');

        await expect(cherry).toBeInTheDocument();

        await userEvent.click(cherry);
        await expect(args.onValueChange).toHaveBeenCalledWith('cherry');
    },
    render: (args) => (
        <Select {...args}>
            <SelectTrigger>
                <SelectValue placeholder="Pick a fruit" />
            </SelectTrigger>
            <SelectContent>
                <SelectItem value="apple">Apple</SelectItem>
                <SelectItem value="banana">Banana</SelectItem>
                <SelectItem value="cherry">Cherry</SelectItem>
            </SelectContent>
        </Select>
    ),
};

export const WithGroups: Story = {
    play: async function ({ canvas, canvasElement }) {
        const trigger = canvas.getByRole('combobox');

        await userEvent.click(trigger);

        const body = within(canvasElement.ownerDocument.body);

        await expect(body.getByText('Fruits')).toBeInTheDocument();
        await expect(body.getByText('Vegetables')).toBeInTheDocument();
        await expect(body.getByText('Apple')).toBeInTheDocument();
        await expect(body.getByText('Carrot')).toBeInTheDocument();
    },
    render: (args) => (
        <Select {...args}>
            <SelectTrigger>
                <SelectValue placeholder="Select food" />
            </SelectTrigger>
            <SelectContent>
                <SelectGroup>
                    <SelectLabel>Fruits</SelectLabel>
                    <SelectItem value="apple">Apple</SelectItem>
                    <SelectItem value="banana">Banana</SelectItem>
                </SelectGroup>
                <SelectSeparator />
                <SelectGroup>
                    <SelectLabel>Vegetables</SelectLabel>
                    <SelectItem value="carrot">Carrot</SelectItem>
                    <SelectItem value="broccoli">Broccoli</SelectItem>
                </SelectGroup>
            </SelectContent>
        </Select>
    ),
};

export const Truncated: Story = {
    play: async function ({ canvas }) {
        const trigger = canvas.getByRole('combobox');
        const truncated = trigger.querySelector('[class*="truncate"]');

        await expect(trigger).toHaveTextContent(
            'A very long workspace name that should be truncated',
        );
        await expect(truncated).toBeInTheDocument();
        await expect(truncated).toHaveClass('truncate');
    },
    render: (args) => (
        <Select defaultValue="long" {...args}>
            <SelectTrigger style={{ width: 200 }}>
                <SelectValue />
            </SelectTrigger>
            <SelectContent>
                <SelectItem value="long">
                    A very long workspace name that should be truncated
                </SelectItem>
                <SelectItem value="short">Short</SelectItem>
            </SelectContent>
        </Select>
    ),
};

export const Disabled: Story = {
    play: async function ({ canvas }) {
        const trigger = canvas.getByRole('combobox');

        await expect(trigger).toBeDisabled();
    },
    render: (args) => (
        <Select disabled {...args}>
            <SelectTrigger>
                <SelectValue placeholder="Disabled" />
            </SelectTrigger>
            <SelectContent>
                <SelectItem value="a">Option A</SelectItem>
            </SelectContent>
        </Select>
    ),
};
