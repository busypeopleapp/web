import * as React from 'react';

import {
    chipsLabelFilter,
    type ILabelTerm,
    printLabelFilter,
} from '@busypeople/lib/labels/filter';
import type { ILabelCategoryValues } from '@busypeople/lib/labels/types';
import { LabelFilterBuilder } from '@busypeople/ui/components/label-filter-builder';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';

const value = (
    id: string,
    name: string,
    position: number,
    color = '#6b7280',
) => ({
    color,
    id,
    name,
    position,
    short: null,
});

const categories: ILabelCategoryValues[] = [
    {
        color: '#7c3aed',
        id: 'k1',
        multiple: false,
        name: 'priority',
        priority: 0,
        short: 'P',
        values: [
            value('v1', 'low', 0, '#16a34a'),
            value('v2', 'medium', 1, '#d97706'),
            value('v3', 'high', 2, '#dc2626'),
        ],
    },
    {
        color: '#0f766e',
        id: 'k2',
        multiple: true,
        name: 'area',
        priority: 3,
        short: null,
        values: [
            value('v4', 'api', 0, '#2563eb'),
            value('v5', 'web', 1, '#c2410c'),
            value('v6', 'docs', 2),
        ],
    },
];

/** The builder, and the expression it makes. */
function Harness({ initial = [] }: { initial?: ILabelTerm[] }) {
    const [chips, setChips] = React.useState(initial);
    return (
        <div>
            <LabelFilterBuilder
                categories={categories}
                chips={chips}
                onChange={setChips}
            />
            <output data-testid="expression">
                {printLabelFilter(chipsLabelFilter(chips))}
            </output>
        </div>
    );
}

const meta: Meta<typeof Harness> = {
    component: Harness,
    title: 'UI/LabelFilterBuilder',
};

export default meta;
type Story = StoryObj<typeof Harness>;

/**
 * Filters added one by one: a single-value category starts at "is", a
 * multiple one at "is any of"; the chips make an AND.
 */
export const BuildsAnExpression: Story = {
    play: async ({ canvas, canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        const expression = () => canvas.getByTestId('expression');

        await userEvent.click(
            canvas.getByRole('combobox', { name: 'Add a filter' }),
        );
        await userEvent.click(
            await body.findByRole('option', { name: 'priority' }),
        );
        const priority = canvas.getByRole('group', {
            name: 'Filter on priority',
        });
        await userEvent.click(
            within(priority).getByRole('button', { name: 'Values' }),
        );
        await userEvent.keyboard('hi{Enter}');
        await expect(expression()).toHaveTextContent('priority::high');

        await userEvent.click(
            canvas.getByRole('combobox', { name: 'Add a filter' }),
        );
        await userEvent.click(
            await body.findByRole('option', { name: 'area' }),
        );
        const area = canvas.getByRole('group', { name: 'Filter on area' });
        await userEvent.click(
            within(area).getByRole('button', { name: 'Values' }),
        );
        await userEvent.click(
            await body.findByRole('option', { name: 'area::api' }),
        );
        await userEvent.click(
            await body.findByRole('option', { name: 'area::web' }),
        );
        await userEvent.keyboard('{Escape}');
        await expect(expression()).toHaveTextContent(
            'priority::high and area::[api, web]',
        );

        // "is set" takes no value.
        await userEvent.click(
            within(area).getByRole('combobox', { name: 'Condition' }),
        );
        await userEvent.click(
            await body.findByRole('option', { name: 'is set' }),
        );
        await expect(expression()).toHaveTextContent(
            'priority::high and area::*',
        );
        await expect(
            // Hidden ones too: the select hides the rest while closing.
            within(area).queryByRole('button', {
                hidden: true,
                name: 'Values',
            }),
        ).toBeNull();

        // Once the select closed: it hides the rest while open.
        await userEvent.click(
            await within(priority).findByRole('button', {
                name: 'Remove this filter',
            }),
        );
        await expect(expression()).toHaveTextContent(/^area::\*$/);
    },
};

/** Chips read from an expression (the URL…), shown as they are. */
export const FromAnExpression: Story = {
    args: {
        initial: [
            {
                category: 'area',
                kind: 'term',
                op: 'none',
                values: ['docs'],
            },
            { category: 'priority', kind: 'term', op: 'unset', values: [] },
        ],
    },
    play: async ({ canvas }) => {
        const area = canvas.getByRole('group', { name: 'Filter on area' });
        await expect(
            within(area).getByRole('combobox', { name: 'Condition' }),
        ).toHaveTextContent('is none of');
        await expect(
            // The last: the first copy only measures chips, unseen.
            within(area).getAllByLabelText('area::docs').at(-1),
        ).toBeVisible();
        await expect(canvas.getByTestId('expression')).toHaveTextContent(
            'area::![docs] and priority::!*',
        );
    },
};

/**
 * More values than fit: whole chips, then "+n"; the popup lists the
 * chosen ones first, each removable.
 */
export const ManyValues: Story = {
    args: {
        initial: [
            {
                category: 'area',
                kind: 'term',
                op: 'any',
                values: ['api', 'web', 'docs'],
            },
        ],
    },
    decorators: [
        (Story) => (
            <div style={{ width: 300 }}>
                <Story />
            </div>
        ),
    ],
    play: async ({ canvas, canvasElement }) => {
        const area = canvas.getByRole('group', { name: 'Filter on area' });
        await waitFor(() =>
            expect(within(area).getByText(/^\+\d$/)).toBeInTheDocument(),
        );
        await userEvent.click(
            within(area).getByRole('button', { name: 'Values' }),
        );
        const body = within(canvasElement.ownerDocument.body);
        const chosen = await body.findByRole('group', { name: 'Chosen' });
        await expect(within(chosen).getAllByLabelText(/^area::/)).toHaveLength(
            3,
        );
        await userEvent.click(
            within(chosen).getByRole('button', { name: 'Remove web' }),
        );
        await expect(canvas.getByTestId('expression')).toHaveTextContent(
            'area::[api, docs]',
        );
    },
};
