import * as React from 'react';

import {
    type IValueChoiceOption,
    ValueChoice,
} from '@busypeople/ui/components/value-choice';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, within } from 'storybook/test';

const LOCALES: IValueChoiceOption[] = [
    { label: 'English (United States)', value: 'en_US' },
    { label: 'Français (France)', value: 'fr_FR' },
    { label: 'Deutsch (Deutschland)', value: 'de_DE' },
    { label: 'Español (España)', value: 'es_ES' },
];

const onValueChange = fn();

/** Keeps the value picked, as a form would. */
function Controlled({
    options,
    start,
}: {
    options: IValueChoiceOption[];
    start: string;
}) {
    const [value, setValue] = React.useState(start);
    return (
        <div style={{ width: 320 }}>
            <ValueChoice
                aria-label="Value"
                options={options}
                value={value}
                onValueChange={(v) => {
                    onValueChange(v);
                    setValue(v);
                }}
            />
            <p>Picked: {value}</p>
        </div>
    );
}

const meta: Meta<typeof Controlled> = {
    beforeEach: () => onValueChange.mockClear(),
    component: Controlled,
    title: 'UI/ValueChoice',
};

export default meta;
type Story = StoryObj<typeof Controlled>;

/** Many values: a select, each value by its label. */
export const ASelect: Story = {
    args: { options: LOCALES, start: 'en_US' },
    play: async ({ canvas }) => {
        const trigger = canvas.getByRole('combobox', { name: 'Value' });
        await expect(trigger).toHaveTextContent('English (United States)');
        await userEvent.click(trigger);
        await userEvent.click(
            await within(document.body).findByRole('option', {
                name: 'Français (France)',
            }),
        );
        await expect(onValueChange).toHaveBeenCalledWith('fr_FR');
        await canvas.findByText('Picked: fr_FR');
    },
};

/** A few values: radios, a value without a label shown as itself. */
export const ShortList: Story = {
    args: {
        options: [{ value: 'smtp' }, { label: 'Log only', value: 'log' }],
        start: 'smtp',
    },
    play: async ({ canvas }) => {
        await expect(canvas.getByRole('radio', { name: 'smtp' })).toBeChecked();
        await userEvent.click(canvas.getByRole('radio', { name: 'Log only' }));
        await expect(onValueChange).toHaveBeenCalledWith('log');
        await canvas.findByText('Picked: log');
    },
};
