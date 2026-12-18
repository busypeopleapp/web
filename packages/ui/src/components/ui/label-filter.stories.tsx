import * as React from 'react';

import type { ILabelCategoryValues } from '@busypeople/lib/labels/types';
import { LabelFilter } from '@busypeople/ui/components/label-filter';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';

const value = (id: string, name: string, position: number) => ({
    color: '#6b7280',
    id,
    name,
    position,
    short: null,
});

const categories: ILabelCategoryValues[] = [
    {
        color: '#7c3aed',
        description: 'How urgent it is',
        id: 'k1',
        multiple: false,
        name: 'priority',
        priority: 0,
        short: null,
        values: [
            value('v1', 'low', 0),
            value('v2', 'medium', 1),
            value('v3', 'high', 2),
        ],
    },
    {
        color: '#0f766e',
        id: 'k2',
        multiple: true,
        name: 'area',
        priority: 3,
        short: null,
        values: [value('v4', 'api', 0), value('v5', 'web', 1)],
    },
];

/** The filter, applied to a value kept here; each applied one spied. */
function Harness({
    initial = '',
    onApplied,
}: {
    initial?: string;
    onApplied: (expression: string) => void;
}) {
    const [applied, setApplied] = React.useState(initial);
    return (
        <div style={{ maxWidth: 640 }}>
            <LabelFilter
                categories={categories}
                value={applied}
                onChange={(expression) => {
                    setApplied(expression);
                    onApplied(expression);
                }}
            />
            <output data-testid="applied">{applied}</output>
        </div>
    );
}

const meta: Meta<typeof Harness> = {
    args: { onApplied: fn() },
    component: Harness,
    title: 'UI/LabelFilter',
};

export default meta;
type Story = StoryObj<typeof Harness>;

/**
 * Text mode: categories then values completed as they're typed, taken with
 * Enter or Tab; Enter applies once nothing is offered.
 */
export const TypesWithCompletion: Story = {
    play: async ({ args, canvas, canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        await userEvent.click(
            canvas.getByRole('button', { name: 'Edit as text' }),
        );
        const input = canvas.getByRole('combobox', { name: 'Label filter' });
        await userEvent.type(input, 'pri');
        await expect(
            await body.findByRole('option', { name: /priority/ }),
        ).toBeInTheDocument();
        await userEvent.keyboard('{Enter}');
        await expect(input).toHaveValue('priority::');
        await userEvent.type(input, 'h');
        await expect(
            await body.findByRole('option', { name: 'high' }),
        ).toBeInTheDocument();
        await userEvent.keyboard('{Tab}');
        await expect(input).toHaveValue('priority::high');
        await userEvent.keyboard('{Enter}');
        await expect(args.onApplied).toHaveBeenLastCalledWith('priority::high');

        await userEvent.type(input, ' or area::!*{Escape}{Enter}');
        await expect(args.onApplied).toHaveBeenLastCalledWith(
            'priority::high or area::!*',
        );
        // An or: the builder can't say it.
        await expect(
            canvas.getByRole('button', { name: 'Use the builder' }),
        ).toBeDisabled();
    },
};

/** What can't be read is said, and not applied. */
export const Invalid: Story = {
    args: { initial: 'priority::high or area::!*' },
    play: async ({ args, canvas }) => {
        const input = canvas.getByRole('combobox', { name: 'Label filter' });
        await userEvent.type(input, ' and ({Escape}');
        await expect(await canvas.findByRole('alert')).toHaveTextContent(
            'The filter stops too soon.',
        );
        await expect(input).toHaveAttribute('aria-invalid', 'true');
        await expect(
            canvas.getByRole('button', { name: 'Apply' }),
        ).toBeDisabled();
        await userEvent.keyboard('{Enter}');
        await expect(args.onApplied).not.toHaveBeenCalled();
    },
};

/** Names the scope doesn't have are underlined. */
export const UnknownNames: Story = {
    args: { initial: 'nope::x or priority::urgent or priority::high' },
    play: async ({ canvasElement }) => {
        const unknown = [
            ...canvasElement.querySelectorAll('[data-unknown]'),
        ].map((e) => e.textContent);
        await expect(unknown).toEqual(['nope', 'urgent']);
    },
};

/**
 * The builder and text say the same: chips go to text, and text made of
 * terms joined by "and" comes back to chips.
 */
export const SwitchesModes: Story = {
    args: { initial: 'priority::high and area::[api, web]' },
    play: async ({ args, canvas }) => {
        await expect(
            canvas.getByRole('group', { name: 'Filter on area' }),
        ).toBeInTheDocument();
        await userEvent.click(
            canvas.getByRole('button', { name: 'Edit as text' }),
        );
        const input = canvas.getByRole('combobox', { name: 'Label filter' });
        await expect(input).toHaveValue('priority::high and area::[api, web]');
        await userEvent.clear(input);
        await userEvent.type(input, 'area::*{Escape}');
        await userEvent.click(
            canvas.getByRole('button', { name: 'Use the builder' }),
        );
        await waitFor(() =>
            expect(args.onApplied).toHaveBeenLastCalledWith('area::*'),
        );
        const area = canvas.getByRole('group', { name: 'Filter on area' });
        await expect(
            within(area).getByRole('combobox', { name: 'Condition' }),
        ).toHaveTextContent('is set');
    },
};
