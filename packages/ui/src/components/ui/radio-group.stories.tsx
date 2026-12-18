import {
    RadioGroup,
    RadioGroupItem,
} from '@busypeople/ui/components/radio-group';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent } from 'storybook/test';

const meta: Meta<typeof RadioGroup> = {
    args: {
        onValueChange: fn(),
    },
    component: RadioGroup,
    tags: ['autodocs'],
    title: 'UI/RadioGroup',
};

export default meta;
type Story = StoryObj<typeof RadioGroup>;

export const Default: Story = {
    play: async function ({ canvas }) {
        const group = canvas.getByRole('radiogroup');

        await expect(group).toBeInTheDocument();
        await expect(group).toHaveAttribute('data-slot', 'radio-group');
    },
    render: (args) => (
        <RadioGroup {...args}>
            <RadioGroupItem value="a" />
            <RadioGroupItem value="b" />
            <RadioGroupItem value="c" />
        </RadioGroup>
    ),
};

export const WithDefaultValue: Story = {
    play: async function ({ canvas }) {
        const radios = canvas.getAllByRole('radio');
        const checked = radios.find(
            (r) => r.getAttribute('data-state') === 'checked',
        );

        await expect(checked).toBeInTheDocument();
        await expect(checked).toHaveAttribute('value', 'b');
    },
    render: (args) => (
        <RadioGroup defaultValue="b" {...args}>
            <RadioGroupItem value="a" />
            <RadioGroupItem value="b" />
            <RadioGroupItem value="c" />
        </RadioGroup>
    ),
};

export const SelectItem: Story = {
    play: async function ({ args, canvas }) {
        const radios = canvas.getAllByRole('radio');

        await userEvent.click(radios[2]);
        await expect(args.onValueChange).toHaveBeenCalledWith('c');
        await expect(radios[2]).toHaveAttribute('data-state', 'checked');
        await expect(radios[0]).toHaveAttribute('data-state', 'unchecked');
    },
    render: (args) => (
        <RadioGroup {...args}>
            <RadioGroupItem value="a" />
            <RadioGroupItem value="b" />
            <RadioGroupItem value="c" />
        </RadioGroup>
    ),
};

export const Disabled: Story = {
    play: async function ({ canvas }) {
        const radios = canvas.getAllByRole('radio');

        for (const radio of radios) {
            await expect(radio).toBeDisabled();
        }
    },
    render: (args) => (
        <RadioGroup disabled {...args}>
            <RadioGroupItem value="a" />
            <RadioGroupItem value="b" />
        </RadioGroup>
    ),
};

export const WithClassName: Story = {
    play: async function ({ canvas }) {
        const group = canvas.getByRole('radiogroup');

        await expect(group).toHaveClass('custom-class');
    },
    render: (args) => (
        <RadioGroup className="custom-class" {...args}>
            <RadioGroupItem value="a" />
            <RadioGroupItem value="b" />
        </RadioGroup>
    ),
};
