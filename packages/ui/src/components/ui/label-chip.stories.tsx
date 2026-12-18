import type { ILabelShown } from '@busypeople/lib/labels/display';
import { LabelChip, LabelChips } from '@busypeople/ui/components/label-chip';
import { cn } from '@busypeople/ui/lib/utils';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, within } from 'storybook/test';

const GREY = '#6b7280';

const label = (
    category: string,
    value: string,
    {
        categoryColor = GREY,
        categoryShort = null,
        valueColor = GREY,
        valueShort = null,
    }: {
        categoryColor?: string;
        categoryShort?: null | string;
        valueColor?: string;
        valueShort?: null | string;
    } = {},
): ILabelShown => ({
    category: { color: categoryColor, name: category, short: categoryShort },
    value: { color: valueColor, name: value, short: valueShort },
});

const priority = label('priority', 'high', {
    categoryColor: '#7c3aed',
    valueColor: '#dc2626',
});
const csm = label('customer-success', 'waiting-on-reply', {
    categoryColor: '#0f766e',
    categoryShort: 'CSM',
    valueColor: '#c2410c',
    valueShort: 'reply',
});
const pale = label('mood', 'sunny', {
    categoryColor: '#fde68a',
    valueColor: '#fef3c7',
});
const tag = label('tag', 'customer');
const area = label('area', 'api', {
    categoryColor: '#0f766e',
    valueColor: '#2563eb',
});
const web = label('area', 'web', {
    categoryColor: '#0f766e',
    valueColor: '#c2410c',
});

const meta: Meta<typeof LabelChip> = {
    args: { label: priority },
    component: LabelChip,
    title: 'UI/LabelChip',
};

export default meta;
type Story = StoryObj<typeof LabelChip>;

/** Gradients from the category's color to the value's; grey by default. */
export const Gallery: Story = {
    play: async ({ canvas }) => {
        for (const name of [
            'priority::high',
            'customer-success::waiting-on-reply',
            'mood::sunny',
            'tag::customer',
        ]) {
            await expect(canvas.getByLabelText(name)).toBeInTheDocument();
        }
        // Dark text on light colors, white elsewhere.
        await expect(canvas.getByLabelText('mood::sunny')).toHaveStyle({
            color: 'rgb(17, 24, 39)',
        });
        await expect(canvas.getByLabelText('tag::customer')).toHaveStyle({
            color: 'rgb(255, 255, 255)',
        });
    },
    render: () => (
        <div className={cn('flex', 'flex-wrap', 'gap-2')}>
            {[priority, csm, pale, tag, area].map((l) => (
                <LabelChip
                    key={`${l.category.name}::${l.value.name}`}
                    label={l}
                />
            ))}
        </div>
    ),
};

/**
 * Compact: short names where set, side by side, the full label in the
 * tooltip and for screen readers.
 */
export const Compact: Story = {
    args: { compact: true, label: csm },
    play: async ({ canvas, canvasElement }) => {
        const chip = canvas.getByLabelText(
            'customer-success::waiting-on-reply',
        );
        await expect(chip).toHaveTextContent('CSM::reply');
        await userEvent.hover(chip);
        const body = within(canvasElement.ownerDocument.body);
        await expect(
            await body.findByRole('tooltip', {
                name: 'customer-success::waiting-on-reply',
            }),
        ).toBeInTheDocument();
    },
};

/** Clicked: to filter on it. */
export const Clickable: Story = {
    args: { onClick: fn() },
    play: async ({ args, canvas }) => {
        await userEvent.click(
            canvas.getByRole('button', { name: 'priority::high' }),
        );
        await expect(args.onClick).toHaveBeenCalledOnce();
    },
};

/** Three chips, then "+n" with the rest. */
export const ChipsWithMore: StoryObj<typeof LabelChips> = {
    play: async ({ canvas, canvasElement }) => {
        await expect(canvas.getAllByRole('listitem')).toHaveLength(4);
        const more = canvas.getByRole('button', { name: '2 more labels' });
        await expect(more).toHaveTextContent('+2');
        await userEvent.hover(more);
        const body = within(canvasElement.ownerDocument.body);
        await expect(
            await body.findByLabelText('area::web'),
        ).toBeInTheDocument();
    },
    render: () => (
        <div style={{ maxWidth: 320 }}>
            <LabelChips
                compact
                labels={[priority, csm, tag, area, web]}
                max={3}
            />
        </div>
    ),
};
