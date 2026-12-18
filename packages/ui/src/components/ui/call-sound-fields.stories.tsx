import { CallSoundFields } from '@busypeople/ui/components/call-sound-fields';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, within } from 'storybook/test';

const meta: Meta<typeof CallSoundFields> = {
    args: {
        onChange: fn(),
        onPlay: fn(),
        sounds: { end: 'E1', join: 'J1', leave: 'L1', start: 'S1' },
    },
    component: CallSoundFields,
    title: 'UI/CallSoundFields',
};

export default meta;
type Story = StoryObj<typeof CallSoundFields>;

/** The first sound is the default; picking one plays it, the button too. */
export const PicksASound: Story = {
    play: async ({ args, canvas, canvasElement }) => {
        await expect(
            canvas.getByRole('combobox', { name: 'Someone joins' }),
        ).toHaveTextContent('Two notes up (default)');
        await userEvent.click(
            canvas.getByRole('combobox', { name: 'Someone joins' }),
        );
        await userEvent.click(
            await within(canvasElement.ownerDocument.body).findByRole(
                'option',
                {
                    name: 'Bubble',
                },
            ),
        );
        await expect(args.onChange).toHaveBeenCalledWith('join', 'J2');
        await expect(args.onPlay).toHaveBeenCalledWith('join', 'J2');
        // Once the list has closed, the page is reachable again.
        await userEvent.click(
            await canvas.findByRole(
                'button',
                { name: 'Listen to “The call ends”' },
                { timeout: 3000 },
            ),
        );
        await expect(args.onPlay).toHaveBeenCalledWith('end', 'E1');
    },
};
