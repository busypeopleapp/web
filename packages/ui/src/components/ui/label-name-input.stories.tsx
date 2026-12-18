import * as React from 'react';

import { LabelChipPreview } from '@busypeople/ui/components/label-chip';
import { LabelNameInput } from '@busypeople/ui/components/label-name-input';
import { LabelPrioritySelect } from '@busypeople/ui/components/label-priority-select';
import { cn } from '@busypeople/ui/lib/utils';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, within } from 'storybook/test';

/** A category's and a value's names, their preview, and a priority. */
function Harness({ onPriority }: { onPriority: (p: number) => void }) {
    const [category, setCategory] = React.useState('');
    const [categoryShort, setCategoryShort] = React.useState('');
    const [value, setValue] = React.useState('');
    const [valueShort, setValueShort] = React.useState('');
    const [priority, setPriority] = React.useState(3);
    return (
        <div
            className={cn('flex', 'flex-col', 'gap-3')}
            style={{ maxWidth: 360 }}
        >
            <LabelNameInput
                aria-label="Category"
                taken={['priority', 'area']}
                value={category}
                onValueChange={setCategory}
            />
            <LabelNameInput
                aria-label="Category short name"
                short
                value={categoryShort}
                onValueChange={setCategoryShort}
            />
            <LabelNameInput
                aria-label="Value"
                value={value}
                onValueChange={setValue}
            />
            <LabelNameInput
                aria-label="Value short name"
                short
                value={valueShort}
                onValueChange={setValueShort}
            />
            <LabelPrioritySelect
                aria-label="Priority"
                value={priority}
                onValueChange={(p) => {
                    setPriority(p);
                    onPriority(p);
                }}
            />
            {category && value && (
                <LabelChipPreview
                    label={{
                        category: {
                            color: '#0f766e',
                            name: category,
                            short: categoryShort || null,
                        },
                        value: {
                            color: '#c2410c',
                            name: value,
                            short: valueShort || null,
                        },
                    }}
                />
            )}
        </div>
    );
}

const meta: Meta<typeof Harness> = {
    args: { onPriority: fn() },
    component: Harness,
    title: 'UI/LabelNameInput',
};

export default meta;
type Story = StoryObj<typeof Harness>;

/**
 * Names checked as typed: a counter, spaces made dashes, characters and
 * names refused; the preview shows both forms.
 */
export const ChecksAsTyped: Story = {
    play: async ({ canvas }) => {
        const category = canvas.getByRole('textbox', { name: 'Category' });
        await userEvent.type(category, 'customer success');
        await expect(category).toHaveValue('customer-success');
        await expect(canvas.getByText('Spaces become -.')).toBeInTheDocument();
        await expect(canvas.getByText('16/16')).toBeInTheDocument();
        await expect(category).not.toHaveAttribute('aria-invalid', 'true');

        await userEvent.type(category, 's');
        await expect(category).toHaveAttribute('aria-invalid', 'true');
        await expect(
            canvas.getByText('At most 16 characters.'),
        ).toBeInTheDocument();

        await userEvent.clear(category);
        await userEvent.type(category, 'Area');
        await expect(
            canvas.getByText('This name is already used.'),
        ).toBeInTheDocument();

        await userEvent.clear(category);
        await userEvent.type(category, '-x');
        await expect(
            canvas.getByText('It starts with a letter or a digit.'),
        ).toBeInTheDocument();

        await userEvent.clear(category);
        await userEvent.type(category, 'a:b');
        await expect(
            canvas.getByText('Only letters, digits, - _ and . are allowed.'),
        ).toBeInTheDocument();
    },
};

/** The preview: in full, and with short names in tight places. */
export const Preview: Story = {
    play: async ({ canvas }) => {
        await userEvent.type(
            canvas.getByRole('textbox', { name: 'Category' }),
            'customer-success',
        );
        await userEvent.type(
            canvas.getByRole('textbox', { name: 'Value' }),
            'waiting',
        );
        const preview = within(canvas.getByRole('group', { name: 'Preview' }));
        await expect(
            preview.getByLabelText('customer-success::waiting'),
        ).toHaveTextContent('customer-success::waiting');
        // No short name yet: one form only.
        await expect(preview.queryByText('In tight places:')).toBeNull();

        const short = canvas.getByRole('textbox', {
            name: 'Category short name',
        });
        await userEvent.type(short, 'CSMxx');
        await expect(canvas.getByText('5/5')).toBeInTheDocument();
        await expect(
            preview.getAllByLabelText('customer-success::waiting')[1],
        ).toHaveTextContent('CSMxx::waiting');
    },
};

/** Priority 0 to 5, 3 by default. */
export const Priority: Story = {
    play: async ({ args, canvas, canvasElement }) => {
        const select = canvas.getByRole('combobox', { name: 'Priority' });
        await expect(select).toHaveTextContent('3 · default');
        await userEvent.click(select);
        const body = within(canvasElement.ownerDocument.body);
        await userEvent.click(
            await body.findByRole('option', { name: '0 · highest' }),
        );
        await expect(args.onPriority).toHaveBeenCalledWith(0);
    },
};
