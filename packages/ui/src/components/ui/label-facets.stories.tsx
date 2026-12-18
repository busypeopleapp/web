import * as React from 'react';

import type { ILabelCategoryValues } from '@busypeople/lib/labels/types';
import { LabelFacets } from '@busypeople/ui/components/label-facets';
import { LabelFilter } from '@busypeople/ui/components/label-filter';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, within } from 'storybook/test';

const value = (id: string, name: string, position: number, count: number) => ({
    color: '#6b7280',
    count,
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
        short: null,
        unset_count: 4,
        values: [value('v1', 'low', 0, 3), value('v3', 'high', 1, 5)],
    },
    {
        color: '#0f766e',
        id: 'k2',
        multiple: true,
        name: 'area',
        priority: 3,
        short: null,
        unset_count: 1,
        values: [value('v4', 'api', 0, 7), value('v5', 'web', 1, 2)],
    },
];

/** The facets beside the filter, both on one expression (the URL's). */
function Harness({ initial = '' }: { initial?: string }) {
    const [expression, setExpression] = React.useState(initial);
    return (
        <div
            style={{
                display: 'grid',
                gap: 24,
                gridTemplateColumns: '200px 1fr',
            }}
        >
            <LabelFacets
                categories={categories}
                value={expression}
                onChange={setExpression}
            />
            <div>
                <LabelFilter
                    categories={categories}
                    value={expression}
                    onChange={setExpression}
                />
                <output data-testid="expression">{expression}</output>
            </div>
        </div>
    );
}

const meta: Meta<typeof Harness> = {
    component: Harness,
    title: 'UI/LabelFacets',
};

export default meta;
type Story = StoryObj<typeof Harness>;

/**
 * Values clicked join their category's "is any of"; "Not set" toggles;
 * the builder beside follows.
 */
export const FiltersByClicking: Story = {
    play: async ({ canvas }) => {
        const facets = within(
            canvas.getByRole('navigation', { name: 'Filter by label' }),
        );
        const expression = () => canvas.getByTestId('expression');
        // Counts beside each value.
        await expect(
            facets.getByRole('button', { name: /area::api/ }),
        ).toHaveTextContent('7');

        await userEvent.click(
            facets.getByRole('button', { name: /area::api/ }),
        );
        await userEvent.click(
            facets.getByRole('button', { name: /area::web/ }),
        );
        await expect(expression()).toHaveTextContent('area::[api, web]');
        await expect(
            facets.getByRole('button', { name: /area::web/ }),
        ).toHaveAttribute('aria-pressed', 'true');
        await expect(
            canvas.getByRole('group', { name: 'Filter on area' }),
        ).toBeInTheDocument();

        await userEvent.click(
            facets.getByRole('button', { name: 'priority not set' }),
        );
        await expect(expression()).toHaveTextContent(
            'area::[api, web] and priority::!*',
        );

        await userEvent.click(
            facets.getByRole('button', { name: /area::api/ }),
        );
        await userEvent.click(
            facets.getByRole('button', { name: /area::web/ }),
        );
        await expect(expression()).toHaveTextContent(/^priority::!\*$/);
    },
};

/** A filter only text can say: the facets show it, and wait. */
export const TextOnly: Story = {
    args: { initial: 'area::api or priority::high' },
    play: async ({ canvas }) => {
        const facets = within(
            canvas.getByRole('navigation', { name: 'Filter by label' }),
        );
        await expect(
            facets.getByText(/The filter is written as text/),
        ).toBeInTheDocument();
        await expect(
            facets.getByRole('button', { name: /area::api/ }),
        ).toBeDisabled();
    },
};
