import { Textarea } from '@busypeople/ui/components/textarea';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent } from 'storybook/test';

const meta: Meta<typeof Textarea> = {
    args: {
        onChange: fn(),
    },
    component: Textarea,
    tags: ['autodocs'],
    title: 'UI/Textarea',
};

export default meta;
type Story = StoryObj<typeof Textarea>;

export const Default: Story = {
    args: { placeholder: 'Enter text...' },
    play: async function ({ canvas }) {
        const textarea = canvas.getByRole('textbox');

        await expect(textarea).toBeInTheDocument();
        await expect(textarea).toHaveAttribute('data-slot', 'textarea');
        await expect(
            canvas.getByPlaceholderText('Enter text...'),
        ).toBeInTheDocument();
    },
};

export const WithValue: Story = {
    args: { defaultValue: 'Hello world' },
    play: async function ({ canvas }) {
        const textarea = canvas.getByRole('textbox');

        await expect(textarea).toHaveValue('Hello world');
    },
};

export const Disabled: Story = {
    args: { disabled: true, placeholder: 'Disabled textarea' },
    play: async function ({ canvas }) {
        const textarea = canvas.getByRole('textbox');

        await expect(textarea).toBeDisabled();
    },
};

export const UserInput: Story = {
    args: { placeholder: 'Type here...' },
    play: async function ({ args, canvas }) {
        const textarea = canvas.getByRole('textbox');

        await userEvent.type(textarea, 'Hello');
        await expect(textarea).toHaveValue('Hello');
        await expect(args.onChange).toHaveBeenCalled();
    },
};

export const WithClassName: Story = {
    args: { className: 'custom-class', placeholder: 'Styled textarea' },
    play: async function ({ canvas }) {
        const textarea = canvas.getByRole('textbox');

        await expect(textarea).toHaveClass('custom-class');
    },
};

export const WithRows: Story = {
    args: { placeholder: 'Fixed rows', rows: 5 },
    play: async function ({ canvas }) {
        const textarea = canvas.getByRole('textbox');

        await expect(textarea).toHaveAttribute('rows', '5');
    },
};

export const WithMaxCharacters: Story = {
    args: { defaultValue: 'hello', maxCharacters: 1024 },
    play: async function ({ canvas }) {
        const textarea = canvas.getByRole('textbox');

        await expect(textarea).toHaveAttribute('maxlength', '1024');
        await expect(canvas.getByText('5/1024')).toBeInTheDocument();
    },
};

export const MaxCharactersUpdatesOnInput: Story = {
    args: { maxCharacters: 50, placeholder: 'Type here...' },
    play: async function ({ canvas }) {
        const textarea = canvas.getByRole('textbox');

        await expect(canvas.getByText('0/50')).toBeInTheDocument();

        await userEvent.type(textarea, 'abc');

        await expect(canvas.getByText('3/50')).toBeInTheDocument();
    },
};
