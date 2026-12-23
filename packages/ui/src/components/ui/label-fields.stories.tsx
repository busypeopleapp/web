import * as React from 'react';

import type {
    IItemLabel,
    ILabelCategoryValues,
} from '@busypeople/lib/labels/types';
import { LabelFields } from '@busypeople/ui/components/label-fields';
import { LabelPicker } from '@busypeople/ui/components/label-picker';
import WorkspaceContext from '@busypeople/ui/hooks/workspace/context';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, within } from 'storybook/test';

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
        id: 'k1',
        multiple: false,
        name: 'priority',
        priority: 0,
        short: null,
        values: [
            value('low', 'low', 0),
            value('medium', 'medium', 1),
            value('high', 'high', 2),
        ],
    },
    {
        color: '#0f766e',
        id: 'k2',
        multiple: true,
        name: 'area',
        priority: 3,
        short: null,
        values: [value('api', 'api', 0), value('web', 'web', 1)],
    },
];

/** An item's labels from value ids, as the API orders them. */
const labelsOf = (ids: string[]): IItemLabel[] =>
    categories.flatMap((category) =>
        category.values
            .filter((v) => ids.includes(v.id))
            .map((v) => ({ category, id: v.id, value: v })),
    );

/** The fields and the picker on one item, saving what they're given. */
function Harness({
    canEdit = true,
    initial = [],
    onManage,
    onSave,
}: {
    canEdit?: boolean;
    initial?: string[];
    onManage?: () => void;
    onSave: (ids: string[]) => void;
}) {
    const [ids, setIds] = React.useState(initial);
    const save = (next: string[]) => {
        setIds(next);
        onSave(next);
    };
    return (
        <div style={{ display: 'grid', gap: 16, maxWidth: 360 }}>
            {canEdit && (
                <LabelPicker
                    categories={categories}
                    labels={labelsOf(ids)}
                    onChange={save}
                    onManage={onManage}
                />
            )}
            <LabelFields
                canEdit={canEdit}
                categories={categories}
                labels={labelsOf(ids)}
                onChange={save}
            />
        </div>
    );
}

const meta: Meta<typeof Harness> = {
    args: { onSave: fn() },
    component: Harness,
    title: 'UI/LabelFields',
};

export default meta;
type Story = StoryObj<typeof Harness>;

/**
 * A single-value category is a select with "None"; a multiple one picks
 * several. Each change saves every value at once.
 */
export const SetsByCategory: Story = {
    play: async ({ args, canvas, canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        await userEvent.click(
            canvas.getByRole('combobox', { name: 'priority' }),
        );
        await userEvent.click(
            await body.findByRole('option', { name: 'priority::medium' }),
        );
        await expect(args.onSave).toHaveBeenLastCalledWith(['medium']);

        // Once the select closed: it hides the rest while open.
        await userEvent.click(
            await canvas.findByRole('button', { name: 'area' }),
        );
        await userEvent.click(
            await body.findByRole('option', { name: 'area::web' }),
        );
        await userEvent.click(
            await body.findByRole('option', { name: 'area::api' }),
        );
        // In the category's order, whatever the order picked.
        await expect(args.onSave).toHaveBeenLastCalledWith([
            'medium',
            'api',
            'web',
        ]);
        await userEvent.keyboard('{Escape}');

        await userEvent.click(
            await canvas.findByRole('combobox', { name: 'priority' }),
        );
        await userEvent.click(
            await body.findByRole('option', { name: 'None' }),
        );
        await expect(args.onSave).toHaveBeenLastCalledWith(['api', 'web']);
    },
};

/** A category and values too long for a narrow column (a task's panel). */
const longCategories: ILabelCategoryValues[] = [false, true].map(
    (multiple, i) => ({
        color: '#7c3aed',
        id: `long${i}`,
        multiple,
        name: multiple ? 'subject' : 'responsibility',
        priority: i,
        short: null,
        values: [value(`long${i}v`, 'communication-and-marketing', 0)],
    }),
);

const LongLabels = ({ canEdit }: { canEdit: boolean }) => (
    <div data-testid="column" style={{ width: 154 }}>
        <LabelFields
            canEdit={canEdit}
            categories={longCategories}
            labels={longCategories.map((category) => ({
                category,
                id: category.values[0]!.id,
                value: category.values[0]!,
            }))}
            onChange={fn()}
        />
    </div>
);

/** Every element shown stays within the column. */
const expectInside = async (column: HTMLElement) => {
    const { right } = column.getBoundingClientRect();
    const chips = column.querySelectorAll('[data-slot="label-chip"]');
    await expect(chips).toHaveLength(2);
    for (const el of [...chips, ...column.querySelectorAll('button, svg')]) {
        await expect(el.getBoundingClientRect().right).toBeLessThanOrEqual(
            right,
        );
    }
};

/** Labels too long: cut inside their field, in full in a tooltip. */
export const LongLabelsStayInside: Story = {
    play: async ({ canvas }) => {
        await expectInside(canvas.getByTestId('column'));
        // Beside the arrow, not under it.
        const field = canvas.getByRole('button', { name: 'subject' });
        const chip = within(field).getByTitle(
            'subject::communication-and-marketing',
        );
        await expect(chip.getBoundingClientRect().right).toBeLessThanOrEqual(
            field.querySelector('svg')!.getBoundingClientRect().left,
        );
        await expect(
            canvas.getByRole('combobox', { name: 'responsibility' }),
        ).toHaveAttribute(
            'title',
            'responsibility::communication-and-marketing',
        );
    },
    render: () => <LongLabels canEdit />,
};

/** The same, only shown. */
export const LongLabelsReadOnly: Story = {
    play: async ({ canvas }) => {
        await expectInside(canvas.getByTestId('column'));
    },
    render: () => <LongLabels canEdit={false} />,
};

/** Only shown: the categories set, as chips. */
export const ReadOnly: Story = {
    args: { canEdit: false, initial: ['api', 'web'] },
    play: async ({ canvas }) => {
        await expect(canvas.queryByText('priority')).toBeNull();
        // The row's title, not the chip's text.
        await expect(
            canvas.getByText('area', { selector: '[id^="label-field-"]' }),
        ).toBeInTheDocument();
        await expect(canvas.getByLabelText('area::api')).toBeInTheDocument();
        await expect(canvas.queryByRole('combobox')).toBeNull();
    },
};

/**
 * In a read-only workspace, even with `canEdit`: no picker, the labels set
 * only shown.
 */
export const InReadOnlyWorkspace: Story = {
    args: { initial: ['api', 'web'], onManage: fn() },
    decorators: [
        (Story) => (
            <WorkspaceContext.Provider
                value={{ ready: true, state: 'read_only' }}
            >
                <Story />
            </WorkspaceContext.Provider>
        ),
    ],
    play: async ({ canvas }) => {
        await expect(
            canvas.queryByRole('button', { name: 'Labels' }),
        ).toBeNull();
        await expect(canvas.queryByRole('combobox')).toBeNull();
        await expect(canvas.queryByRole('button', { name: 'area' })).toBeNull();
        await expect(canvas.getByLabelText('area::api')).toBeInTheDocument();
        await expect(canvas.getByLabelText('area::web')).toBeInTheDocument();
    },
};

/**
 * The picker searches `category::value`, grouped by category: a value of a
 * single-value category swaps the old one out; admins get "Manage labels".
 */
export const QuickPicker: Story = {
    args: { initial: ['low'], onManage: fn() },
    play: async ({ args, canvas, canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        await userEvent.click(canvas.getByRole('button', { name: 'Labels' }));
        await userEvent.keyboard('prio::hi{Enter}');
        await expect(args.onSave).toHaveBeenLastCalledWith(['high']);
        const search = body.getByRole('combobox', { name: 'Search labels' });
        await userEvent.clear(search);
        // Swapped: high in, low out.
        await expect(
            body.getByRole('option', { name: 'priority::high' }),
        ).toHaveAttribute('aria-selected', 'true');
        await expect(
            body.getByRole('option', { name: 'priority::low' }),
        ).toHaveAttribute('aria-selected', 'false');
        await userEvent.type(search, 'web');
        await expect(
            body
                .getAllByRole('option')
                .map((o) => o.getAttribute('aria-label') ?? o.textContent),
        ).toEqual(['area::web']);
        await userEvent.keyboard('{Enter}');
        await expect(args.onSave).toHaveBeenLastCalledWith(['high', 'web']);

        await userEvent.click(
            body.getByRole('button', { name: 'Manage labels' }),
        );
        await expect(args.onManage).toHaveBeenCalledOnce();
    },
};

/** At 50 labels, nothing more can be added; values can still go. */
export const AtTheLimit: Story = {
    play: async ({ canvas, canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        await userEvent.click(canvas.getByRole('button', { name: 'area' }));
        await expect(
            await body.findByRole('option', { name: 'area::web' }),
        ).toHaveAttribute('aria-disabled', 'true');
        await expect(
            body.getByRole('option', { name: 'area::api' }),
        ).not.toHaveAttribute('aria-disabled');
    },
    render: function Render(args) {
        // 49 labels of other categories, and area::api.
        const many: ILabelCategoryValues[] = Array.from(
            { length: 49 },
            (_, i) => ({
                color: '#6b7280',
                id: `x${i}`,
                multiple: false,
                name: `c${i}`,
                priority: 5,
                short: null,
                values: [value(`x${i}v`, 'v', 0)],
            }),
        );
        const all = [...categories, ...many];
        const labels: IItemLabel[] = [
            ...many.map((category) => ({
                category,
                id: category.values[0]!.id,
                value: category.values[0]!,
            })),
            {
                category: categories[1]!,
                id: 'api',
                value: categories[1]!.values[0]!,
            },
        ];
        return (
            <LabelFields
                canEdit
                categories={all}
                labels={labels}
                onChange={args.onSave}
            />
        );
    },
};
