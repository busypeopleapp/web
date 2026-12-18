import { PicturePicker } from '@busypeople/ui/components/picture-picker';
import WorkspaceContext, {
    type Workspace,
} from '@busypeople/ui/hooks/workspace/context';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';

/**
 * A fake camera: a painted canvas filmed as a video stream, listed or not.
 * Gives back the browser's own on cleanup.
 */
function fakeCamera(present: boolean) {
    const media = navigator.mediaDevices;
    const own = {
        enumerateDevices: media.enumerateDevices.bind(media),
        getUserMedia: media.getUserMedia.bind(media),
    };
    const canvas = document.createElement('canvas');
    canvas.width = 640;
    canvas.height = 480;
    const context = canvas.getContext('2d')!;
    const paint = setInterval(() => {
        context.fillStyle = '#3a6';
        context.fillRect(0, 0, 640, 480);
    }, 50);
    Object.assign(media, {
        enumerateDevices: () =>
            Promise.resolve(
                present
                    ? [{ deviceId: '', kind: 'videoinput', label: '' }]
                    : [],
            ),
        getUserMedia: () => Promise.resolve(canvas.captureStream(20)),
    });
    return () => {
        clearInterval(paint);
        Object.assign(media, own);
    };
}

/**
 * The picture `onSave` is next called with. Awaited rather than polled:
 * the browser encodes a canvas in its idle time, over a second on a busy
 * machine.
 */
const nextPicture = (onSave: unknown) =>
    new Promise<Blob>((resolve) => {
        (onSave as ReturnType<typeof fn>).mockImplementationOnce(
            (picture: Blob) => {
                resolve(picture);
                return Promise.resolve();
            },
        );
    });

const meta: Meta<typeof PicturePicker> = {
    args: {
        hasPicture: false,
        onRemove: fn(() => Promise.resolve()),
        onSave: fn(() => Promise.resolve()),
        title: 'Your picture',
    },
    component: PicturePicker,
    tags: ['autodocs'],
    title: 'UI/PicturePicker',
};

export default meta;
type Story = StoryObj<typeof PicturePicker>;

/** A photo taken with the camera, then framed, then saved. */
export const TakesAPhoto: Story = {
    beforeEach: () => fakeCamera(true),
    play: async ({ args, canvas, canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        await userEvent.click(
            await canvas.findByRole('button', { name: 'Take a picture' }),
        );
        const take = await body.findByRole('button', {
            name: 'Take the picture',
        });
        await waitFor(() => expect(take).toBeEnabled());
        await userEvent.click(take);
        // The photo is encoded first, in the browser's idle time: nothing
        // to wait on but the cropper, so a long while.
        const save = await body.findByRole(
            'button',
            { name: 'Save the picture' },
            { timeout: 30_000 },
        );
        await waitFor(() => expect(save).toBeEnabled());
        const picture = nextPicture(args.onSave);
        await userEvent.click(save);
        // The short side of 640×480, square.
        const bitmap = await createImageBitmap(await picture);
        await expect(args.onSave).toHaveBeenCalledOnce();
        await expect([bitmap.width, bitmap.height]).toEqual([480, 480]);
    },
};

/** Without a camera: only an image to pick. */
export const WithoutCamera: Story = {
    beforeEach: () => fakeCamera(false),
    play: async ({ canvas }) => {
        await expect(
            await canvas.findByRole('button', { name: 'Choose a picture' }),
        ).toBeVisible();
        await expect(
            canvas.queryByRole('button', { name: 'Take a picture' }),
        ).toBeNull();
    },
};

/** A picture set: changed, or removed. */
export const RemovesThePicture: Story = {
    args: { hasPicture: true },
    beforeEach: () => fakeCamera(false),
    play: async ({ args, canvas }) => {
        await expect(
            canvas.getByRole('button', { name: 'Change the picture' }),
        ).toBeVisible();
        await userEvent.click(
            canvas.getByRole('button', { name: 'Remove the picture' }),
        );
        await expect(args.onRemove).toHaveBeenCalledOnce();
    },
};

/**
 * An image dropped on the zone (a mouse, not a touch screen): lit while
 * over it, then framed and saved.
 */
export const DropsAnImage: Story = {
    args: { dropZone: true },
    beforeEach: () => fakeCamera(false),
    play: async ({ args, canvas, canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        const painted = document.createElement('canvas');
        painted.width = 300;
        painted.height = 300;
        painted.getContext('2d')!.fillRect(0, 0, 300, 300);
        const blob = await new Promise<Blob>((resolve) =>
            painted.toBlob((b) => resolve(b!), 'image/png'),
        );
        const dataTransfer = new DataTransfer();
        dataTransfer.items.add(
            new File([blob], 'me.png', { type: 'image/png' }),
        );
        const zone = canvas.getByRole('button', {
            name: 'Drop an image here, or click to choose one',
        });
        // Real drag events: they carry the file.
        const drag = (type: string) =>
            zone.dispatchEvent(
                new DragEvent(type, {
                    bubbles: true,
                    cancelable: true,
                    dataTransfer,
                }),
            );
        drag('dragover');
        await waitFor(() => expect(zone).toHaveAttribute('data-state', 'over'));
        drag('drop');
        await waitFor(() => expect(zone).toHaveAttribute('data-state', 'idle'));
        const save = await body.findByRole('button', {
            name: 'Save the picture',
        });
        await waitFor(() => expect(save).toBeEnabled());
        const picture = nextPicture(args.onSave);
        await userEvent.click(save);
        await picture;
        await expect(args.onSave).toHaveBeenCalledOnce();
    },
};

/** A read-only workspace: nothing to pick or remove, a note says why. */
export const ReadOnly: Story = {
    args: { dropZone: true, hasPicture: true },
    beforeEach: () => fakeCamera(true),
    decorators: [
        (Story) => (
            <WorkspaceContext.Provider
                value={{
                    ready: true,
                    state: 'read_only',
                    workspace: { id: 'w1' } as Workspace,
                }}
            >
                <Story />
            </WorkspaceContext.Provider>
        ),
    ],
    play: async ({ canvas }) => {
        await expect(
            await canvas.findByText('This workspace is read-only.'),
        ).toBeVisible();
        await expect(canvas.queryByRole('button')).toBeNull();
    },
};
