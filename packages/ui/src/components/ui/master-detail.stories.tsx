import * as React from 'react';

import { MasterDetail } from '@busypeople/ui/components/master-detail';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';

const ITEMS = ['Users', 'Storage', 'Messages'];

/** A list of three items, in a container `width` pixels wide. */
const Harness = ({ width }: { width: number }) => {
    const [picked, setPicked] = React.useState<null | string>(null);
    return (
        <div style={{ width }}>
            <MasterDetail
                detail={() =>
                    picked && <p data-testid="detail">Detail of {picked}</p>
                }
                detailLabel="Item"
                empty={<p>Pick an item</p>}
                list={({ open }) => (
                    <ul>
                        {ITEMS.map((item) => (
                            <li key={item}>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setPicked(item);
                                        open();
                                    }}
                                >
                                    {item}
                                </button>
                            </li>
                        ))}
                    </ul>
                )}
            />
        </div>
    );
};

const meta: Meta<typeof Harness> = {
    component: Harness,
    title: 'UI/MasterDetail',
};
export default meta;
type Story = StoryObj<typeof Harness>;

/** Room enough: the detail beside the list, an empty state first. */
export const SideBySide: Story = {
    args: { width: 1100 },
    play: async ({ canvas, canvasElement }) => {
        await expect(canvas.getByText('Pick an item')).toBeVisible();
        await userEvent.click(canvas.getByRole('button', { name: 'Storage' }));
        await expect(canvas.getByTestId('detail')).toHaveTextContent(
            'Detail of Storage',
        );
        await expect(
            canvasElement.ownerDocument.querySelector('[role="dialog"]'),
        ).toBeNull();
    },
};

/** Narrow: the list alone, the item in a popup when picked. */
export const Narrow: Story = {
    args: { width: 600 },
    play: async ({ canvas, canvasElement }) => {
        // Once measured: no room for the empty detail.
        await waitFor(() =>
            expect(canvas.queryByText('Pick an item')).toBeNull(),
        );
        await userEvent.click(canvas.getByRole('button', { name: 'Users' }));
        const body = within(canvasElement.ownerDocument.body);
        const dialog = await body.findByRole('dialog');
        await expect(within(dialog).getByTestId('detail')).toHaveTextContent(
            'Detail of Users',
        );
        await userEvent.keyboard('{Escape}');
        await waitFor(() => expect(body.queryByRole('dialog')).toBeNull());
    },
};
