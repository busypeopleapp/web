import { TimeZonePicker } from '@busypeople/ui/components/time-zone-picker';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';

const meta: Meta<typeof TimeZonePicker> = {
    args: {
        clearLabel: 'This device’s time zone',
        onValueChange: fn(),
        value: null,
    },
    component: TimeZonePicker,
    render: (args) => (
        <div style={{ width: 360 }}>
            <TimeZonePicker {...args} />
        </div>
    ),
    title: 'UI/TimeZonePicker',
};

export default meta;
type Story = StoryObj<typeof TimeZonePicker>;

/** Typing part of a name: the matches; a click picks one. */
export const SearchesByName: Story = {
    play: async ({ args, canvas, canvasElement }) => {
        await expect(
            canvas.getByRole('button', { name: /This device’s time zone/ }),
        ).toBeInTheDocument();
        await userEvent.click(canvas.getByRole('button'));
        const body = within(canvasElement.ownerDocument.body);
        const search = await body.findByRole('combobox', {
            name: 'Search time zones',
        });
        await userEvent.type(search, 'Paris');
        await waitFor(() =>
            expect(body.getAllByRole('option')).toHaveLength(1),
        );
        await userEvent.click(body.getByRole('option', { name: /Paris/ }));
        await expect(args.onValueChange).toHaveBeenCalledWith('Europe/Paris');
    },
};

/** UTC is a zone of its own, found and picked like the others. */
export const PicksUTC: Story = {
    play: async ({ args, canvas, canvasElement }) => {
        await userEvent.click(canvas.getByRole('button'));
        const body = within(canvasElement.ownerDocument.body);
        const search = await body.findByRole('combobox', {
            name: 'Search time zones',
        });
        await userEvent.type(search, 'UTC');
        const utc = await body.findByRole('option', { name: /^UTC$|· UTC$/ });
        await userEvent.click(utc);
        await expect(args.onValueChange).toHaveBeenCalledWith('UTC');
    },
};

/** The keyboard: arrows through the matches, Enter picks. */
export const Keyboard: Story = {
    play: async ({ args, canvas, canvasElement }) => {
        await userEvent.click(canvas.getByRole('button'));
        const body = within(canvasElement.ownerDocument.body);
        const search = await body.findByRole('combobox');
        await userEvent.type(search, 'europe');
        await waitFor(() =>
            expect(body.getAllByRole('option').length).toBeGreaterThan(2),
        );
        const options = body.getAllByRole('option');
        await userEvent.keyboard('{ArrowDown}{ArrowDown}{ArrowUp}');
        await expect(options[1]).toHaveAttribute('data-active', 'true');
        await userEvent.keyboard('{Enter}');
        // The label is `UTC+01:00 · Europe/…`, underscores as spaces.
        const name = options[1]!.textContent!.split(' · ')[1]!;
        await expect(args.onValueChange).toHaveBeenCalledWith(
            name.replaceAll(' ', '_'),
        );
    },
};

/** The "no zone" choice, first while nothing is typed. */
export const ClearsTheZone: Story = {
    args: { value: 'Asia/Tokyo' },
    play: async ({ args, canvas, canvasElement }) => {
        await expect(canvas.getByRole('button')).toHaveTextContent(
            'Asia/Tokyo',
        );
        await userEvent.click(canvas.getByRole('button'));
        const body = within(canvasElement.ownerDocument.body);
        const options = await body.findAllByRole('option');
        await expect(options[0]).toHaveTextContent('This device’s time zone');
        await expect(
            body.getByRole('option', { name: /Asia\/Tokyo/ }),
        ).toHaveAttribute('aria-selected', 'true');
        await userEvent.click(options[0]!);
        await expect(args.onValueChange).toHaveBeenCalledWith(null);
    },
};

/** Nothing matches: said. */
export const NoMatch: Story = {
    play: async ({ canvas, canvasElement }) => {
        await userEvent.click(canvas.getByRole('button'));
        const body = within(canvasElement.ownerDocument.body);
        await userEvent.type(await body.findByRole('combobox'), 'Atlantis');
        await expect(
            await body.findByText('No time zone found.'),
        ).toBeInTheDocument();
    },
};
