import * as React from 'react';

import { DomainsInput } from '@busypeople/ui/components/domains-input';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent } from 'storybook/test';

interface IHarnessProps {
    disabled?: boolean;
    initial?: string;
    max?: number;
    onValue: (value: string) => void;
}

/** The editor, its value shown under it as sent. */
function Harness({ disabled, initial = '', max, onValue }: IHarnessProps) {
    const [value, setValue] = React.useState(initial);
    return (
        <form style={{ maxWidth: 420 }} onSubmit={(e) => e.preventDefault()}>
            <DomainsInput
                aria-label="Allowed domains"
                disabled={disabled}
                max={max}
                value={value}
                onChange={(next) => {
                    setValue(next);
                    onValue(next);
                }}
            />
            <output aria-label="Value">{value}</output>
        </form>
    );
}

const meta: Meta<typeof Harness> = {
    args: { onValue: fn() },
    component: Harness,
    title: 'UI/DomainsInput',
};

export default meta;
type Story = StoryObj<typeof Harness>;

/** Added with Enter and a comma, lowercased, a leading \@ dropped, once each. */
export const AddsAsTyped: Story = {
    play: async ({ args, canvas }) => {
        const field = canvas.getByRole('textbox', { name: 'Allowed domains' });
        await userEvent.type(field, 'Example.com{Enter}');
        await userEvent.type(field, '@corp.example.org,');
        await userEvent.type(field, 'example.com{Enter}');
        await expect(canvas.getByLabelText('Value')).toHaveTextContent(
            'example.com,corp.example.org',
        );
        await expect(field).toHaveValue('');
        await expect(args.onValue).toHaveBeenLastCalledWith(
            'example.com,corp.example.org',
        );
    },
};

/** A pasted list: every domain at once. */
export const AddsAPastedList: Story = {
    play: async ({ canvas }) => {
        const field = canvas.getByRole('textbox', { name: 'Allowed domains' });
        await userEvent.click(field);
        await userEvent.paste('a.com, b.org\nc.net');
        await expect(canvas.getByLabelText('Value')).toHaveTextContent(
            'a.com,b.org,c.net',
        );
    },
};

/** Removed with its button, or the last one with Backspace; none is "". */
export const Removes: Story = {
    args: { initial: 'a.com,b.org' },
    play: async ({ args, canvas }) => {
        await userEvent.click(
            canvas.getByRole('button', { name: 'Remove a.com' }),
        );
        await expect(canvas.getByLabelText('Value')).toHaveTextContent('b.org');
        const field = canvas.getByRole('textbox', { name: 'Allowed domains' });
        await userEvent.type(field, '{Backspace}');
        await expect(args.onValue).toHaveBeenLastCalledWith('');
    },
};

/** At the limit, the field gives way to a note. */
export const AtTheLimit: Story = {
    args: { initial: 'a.com', max: 2 },
    play: async ({ canvas }) => {
        const field = canvas.getByRole('textbox', { name: 'Allowed domains' });
        await userEvent.click(field);
        await userEvent.paste('b.org,c.net');
        await expect(canvas.getByLabelText('Value')).toHaveTextContent(
            'a.com,b.org',
        );
        await expect(canvas.queryByRole('textbox')).toBeNull();
        await expect(canvas.getByText('At most 2 domains.')).toBeVisible();
    },
};

/** Read only: the chips without their buttons; none is every domain. */
export const Disabled: Story = {
    args: { disabled: true },
    play: async ({ canvas }) => {
        await expect(canvas.queryByRole('textbox')).toBeNull();
        await expect(canvas.getByText('Every domain')).toBeVisible();
    },
};
