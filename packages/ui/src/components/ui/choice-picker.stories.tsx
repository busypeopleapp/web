import * as React from 'react';

import {
    ChoicePicker,
    type IChoicePickerProps,
} from '@busypeople/ui/components/choice-picker';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';

const FRUITS = [
    { id: 'apple', label: 'Apple' },
    { description: 'Yellow', id: 'banana', label: 'Banana' },
    { id: 'cherry', label: 'Cherry' },
];

/** Keeps what is chosen, and searches the names. */
function Demo({ onChange, value: first, ...props }: IChoicePickerProps) {
    const [value, setValue] = React.useState(first);
    const [query, setQuery] = React.useState('');
    return (
        <>
            <label htmlFor="fruit">Fruit</label>
            <ChoicePicker
                {...props}
                choices={FRUITS.filter(({ label }) =>
                    label.toLowerCase().includes(query.toLowerCase()),
                )}
                id="fruit"
                query={query}
                value={value}
                onChange={(ids) => {
                    setValue(ids);
                    onChange(ids);
                }}
                onQueryChange={setQuery}
            />
        </>
    );
}

const meta: Meta<typeof ChoicePicker> = {
    args: {
        choices: FRUITS,
        empty: 'No fruit',
        lookup: (id) => FRUITS.find((one) => one.id === id) ?? null,
        onChange: fn(),
        onQueryChange: fn(),
        query: '',
        value: [],
    },
    component: ChoicePicker,
    render: (args) => <Demo {...args} />,
    title: 'UI/ChoicePicker',
};

export default meta;
type Story = StoryObj<typeof ChoicePicker>;

/** One choice, with the keyboard alone. */
export const Single: Story = {
    play: async ({ args, canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        const trigger = body.getByRole('button', { name: 'Fruit' });
        trigger.focus();
        await userEvent.keyboard('{Enter}');
        const search = await body.findByRole('combobox');
        await waitFor(() => expect(search).toHaveFocus());
        await userEvent.keyboard('{ArrowDown}');
        await expect(search).toHaveAttribute(
            'aria-activedescendant',
            body.getByRole('option', { name: /Banana/ }).id,
        );
        await userEvent.keyboard('{Enter}');
        await expect(args.onChange).toHaveBeenLastCalledWith(['banana']);
        await waitFor(() => expect(trigger).toHaveFocus());
        await expect(trigger).toHaveTextContent('Banana');
        await expect(trigger).toHaveAccessibleDescription('Banana');
    },
};

/** Several, searched, then removed one by one; one isn't there anymore. */
export const Multiple: Story = {
    args: { multiple: true, value: ['kiwi'] },
    play: async ({ args, canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        await expect(body.getByText('Unavailable')).toBeVisible();
        await userEvent.click(body.getByRole('button', { name: 'Fruit' }));
        const search = await body.findByRole('combobox');
        await userEvent.type(search, 'zzz');
        await expect(await body.findByText('No fruit')).toBeInTheDocument();
        await userEvent.clear(search);
        await userEvent.type(search, 'cher{Enter}');
        await expect(args.onChange).toHaveBeenLastCalledWith([
            'kiwi',
            'cherry',
        ]);
        await expect(
            body.getByRole('option', { name: /Cherry/ }),
        ).toHaveAttribute('aria-selected', 'true');
        await userEvent.keyboard('{Escape}');
        await userEvent.click(
            await body.findByRole('button', { name: 'Remove Unavailable' }),
        );
        await expect(args.onChange).toHaveBeenLastCalledWith(['cherry']);
    },
};
