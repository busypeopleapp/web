import {
    InputGroup,
    InputGroupAddon,
    InputGroupButton,
    InputGroupInput,
    InputGroupText,
    InputGroupTextarea,
} from '@busypeople/ui/components/input-group';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { Eye, SearchIcon } from 'lucide-react';
import { expect, fn, userEvent } from 'storybook/test';

const meta: Meta<typeof InputGroup> = {
    component: InputGroup,
    tags: ['autodocs'],
    title: 'UI/InputGroup',
};

export default meta;
type Story = StoryObj<typeof InputGroup>;

export const Default: Story = {
    play: async function ({ canvasElement }) {
        const group = canvasElement.querySelector('[data-slot="input-group"]');

        await expect(group).toBeInTheDocument();
        await expect(group).toHaveAttribute('role', 'group');

        const input = canvasElement.querySelector(
            '[data-slot="input-group-control"]',
        );
        await expect(input).toBeInTheDocument();
    },
    render: () => (
        <InputGroup>
            <InputGroupInput placeholder="Enter text..." />
        </InputGroup>
    ),
};

export const WithInlineStartAddon: Story = {
    play: async function ({ canvas }) {
        await expect(canvas.getByText('https://')).toBeInTheDocument();

        const addon = canvas
            .getByText('https://')
            .closest('[data-slot="input-group-addon"]');
        await expect(addon).toHaveAttribute('data-align', 'inline-start');
    },
    render: () => (
        <InputGroup>
            <InputGroupAddon>
                <InputGroupText>https://</InputGroupText>
            </InputGroupAddon>
            <InputGroupInput placeholder="example.com" />
        </InputGroup>
    ),
};

export const WithInlineEndAddon: Story = {
    play: async function ({ canvas }) {
        await expect(canvas.getByText('@example.com')).toBeInTheDocument();

        const addon = canvas
            .getByText('@example.com')
            .closest('[data-slot="input-group-addon"]');
        await expect(addon).toHaveAttribute('data-align', 'inline-end');
    },
    render: () => (
        <InputGroup>
            <InputGroupInput placeholder="Username" />
            <InputGroupAddon align="inline-end">
                <InputGroupText>@example.com</InputGroupText>
            </InputGroupAddon>
        </InputGroup>
    ),
};

export const WithIcon: Story = {
    play: async function ({ canvasElement }) {
        const svg = canvasElement.querySelector('svg');
        await expect(svg).toBeInTheDocument();

        const input = canvasElement.querySelector('input');
        await expect(input).toHaveAttribute('placeholder', 'Search...');
    },
    render: () => (
        <InputGroup>
            <InputGroupAddon>
                <InputGroupText>
                    <SearchIcon />
                </InputGroupText>
            </InputGroupAddon>
            <InputGroupInput placeholder="Search..." />
        </InputGroup>
    ),
};

export const WithButton: Story = {
    args: {},
    play: async function ({ canvas }) {
        const button = canvas.getByRole('button', { name: 'Go' });

        await expect(button).toBeInTheDocument();
        await expect(button).toHaveAttribute('type', 'button');
    },
    render: () => (
        <InputGroup>
            <InputGroupInput placeholder="Search..." />
            <InputGroupAddon align="inline-end">
                <InputGroupButton onClick={fn()}>Go</InputGroupButton>
            </InputGroupAddon>
        </InputGroup>
    ),
};

export const WithIconButton: Story = {
    play: async function ({ canvas }) {
        const button = canvas.getByRole('button', {
            name: 'Toggle visibility',
        });

        await expect(button).toBeInTheDocument();
    },
    render: () => (
        <InputGroup>
            <InputGroupInput placeholder="Password" type="password" />
            <InputGroupAddon align="inline-end">
                <InputGroupButton aria-label="Toggle visibility">
                    <Eye />
                </InputGroupButton>
            </InputGroupAddon>
        </InputGroup>
    ),
};

export const BothAddons: Story = {
    play: async function ({ canvas }) {
        await expect(canvas.getByText('$')).toBeInTheDocument();
        await expect(canvas.getByText('USD')).toBeInTheDocument();
    },
    render: () => (
        <InputGroup>
            <InputGroupAddon>
                <InputGroupText>$</InputGroupText>
            </InputGroupAddon>
            <InputGroupInput placeholder="0.00" />
            <InputGroupAddon align="inline-end">
                <InputGroupText>USD</InputGroupText>
            </InputGroupAddon>
        </InputGroup>
    ),
};

export const WithTextarea: Story = {
    play: async function ({ canvasElement }) {
        const textarea = canvasElement.querySelector('textarea');
        await expect(textarea).toBeInTheDocument();
        await expect(textarea).toHaveAttribute(
            'data-slot',
            'input-group-control',
        );

        const addon = canvasElement.querySelector(
            '[data-slot="input-group-addon"]',
        );
        await expect(addon).toHaveAttribute('data-align', 'block-end');
    },
    render: () => (
        <InputGroup>
            <InputGroupTextarea placeholder="Write a message..." />
            <InputGroupAddon align="block-end">
                <InputGroupButton>Send</InputGroupButton>
            </InputGroupAddon>
        </InputGroup>
    ),
};

export const AddonFocusesInput: Story = {
    play: async function ({ canvas }) {
        const addonText = canvas.getByText('Label');
        const input = canvas.getByPlaceholderText('Click the label');

        await userEvent.click(addonText);
        await expect(input).toHaveFocus();
    },
    render: () => (
        <InputGroup>
            <InputGroupAddon>
                <InputGroupText>Label</InputGroupText>
            </InputGroupAddon>
            <InputGroupInput placeholder="Click the label" />
        </InputGroup>
    ),
};

export const WithClassName: Story = {
    play: async function ({ canvasElement }) {
        const group = canvasElement.querySelector('[data-slot="input-group"]');

        await expect(group).toHaveClass('custom-class');
    },
    render: () => (
        <InputGroup className="custom-class">
            <InputGroupInput placeholder="Styled" />
        </InputGroup>
    ),
};
