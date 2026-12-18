import { PictureCropper } from '@busypeople/ui/components/picture-cropper';

import type { Meta, StoryObj } from '@storybook/react-vite';
import {
    expect,
    fireEvent,
    fn,
    userEvent,
    waitFor,
    within,
} from 'storybook/test';

/** An image file drawn here: two colored halves, `width` × `height`. */
async function image(width: number, height: number): Promise<File> {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d')!;
    context.fillStyle = '#c33';
    context.fillRect(0, 0, width / 2, height);
    context.fillStyle = '#36c';
    context.fillRect(width / 2, 0, width / 2, height);
    const blob = await new Promise<Blob>((resolve) =>
        canvas.toBlob((b) => resolve(b!), 'image/png'),
    );
    return new File([blob], 'photo.png', { type: 'image/png' });
}

/**
 * The picture `onSave` is next called with (then refused with `error`, if
 * any). Awaited rather than polled: the browser encodes a canvas in its
 * idle time, over a second on a busy machine.
 */
const nextPicture = (onSave: unknown, error?: Error) =>
    new Promise<Blob>((resolve) => {
        (onSave as ReturnType<typeof fn>).mockImplementationOnce(
            (picture: Blob) => {
                resolve(picture);
                return error ? Promise.reject(error) : Promise.resolve();
            },
        );
    });

const meta: Meta<typeof PictureCropper> = {
    args: {
        onOpenChange: fn(),
        onSave: fn(() => Promise.resolve()),
        title: 'Your picture',
    },
    component: PictureCropper,
    tags: ['autodocs'],
    title: 'UI/PictureCropper',
};

export default meta;
type Story = StoryObj<typeof PictureCropper>;

/** The square under the circle, exported: the short side, square. */
export const SavesASquare: Story = {
    loaders: [async () => ({ file: await image(600, 400) })],
    play: async ({ args, canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        const save = await body.findByRole('button', {
            name: 'Save the picture',
        });
        await waitFor(() => expect(save).toBeEnabled());
        const picture = nextPicture(args.onSave);
        await userEvent.click(save);
        const bitmap = await createImageBitmap(await picture);
        await expect(args.onSave).toHaveBeenCalledOnce();
        // 400px of source, under 512: exported as it is.
        await expect([bitmap.width, bitmap.height]).toEqual([400, 400]);
    },
    render: (args, { loaded }) => (
        <PictureCropper {...args} file={loaded.file as File} />
    ),
};

/** Zoomed in: a smaller square of the source, never under 128 px. */
export const ZoomCropsCloser: Story = {
    loaders: [async () => ({ file: await image(600, 400) })],
    play: async ({ args, canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        const zoom = await body.findByRole('slider', { name: 'Zoom' });
        await waitFor(() => expect(zoom).toBeEnabled());
        fireEvent.change(zoom, { target: { value: '2' } });
        const picture = nextPicture(args.onSave);
        await userEvent.click(
            body.getByRole('button', { name: 'Save the picture' }),
        );
        const bitmap = await createImageBitmap(await picture);
        await expect(args.onSave).toHaveBeenCalledOnce();
        await expect(bitmap.width).toBe(200);
    },
    render: (args, { loaded }) => (
        <PictureCropper {...args} file={loaded.file as File} />
    ),
};

/** Too small to be a picture: said, nothing to save. */
export const TooSmall: Story = {
    loaders: [async () => ({ file: await image(100, 100) })],
    play: async ({ canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        const message = await body.findByText(
            'The image is too small: 128 × 128 pixels at least.',
        );
        // Once the dialog has faded in.
        await waitFor(() => expect(message).toBeVisible());
        await expect(
            body.getByRole('button', { name: 'Save the picture' }),
        ).toBeDisabled();
    },
    render: (args, { loaded }) => (
        <PictureCropper {...args} file={loaded.file as File} />
    ),
};

/** Refused by the server: its reason under the image, still open. */
export const SaveRefused: Story = {
    loaders: [async () => ({ file: await image(600, 400) })],
    play: async ({ args, canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        const save = await body.findByRole('button', {
            name: 'Save the picture',
        });
        await waitFor(() => expect(save).toBeEnabled());
        const picture = nextPicture(
            args.onSave,
            new Error('The picture must be square.'),
        );
        await userEvent.click(save);
        await picture;
        await expect(
            await body.findByText('The picture must be square.'),
        ).toBeInTheDocument();
        await waitFor(() => expect(save).toBeEnabled());
    },
    render: (args, { loaded }) => (
        <PictureCropper {...args} file={loaded.file as File} />
    ),
};
