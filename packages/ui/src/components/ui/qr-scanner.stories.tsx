import { QrCode } from '@busypeople/ui/components/qr-code';
import { QrScanner } from '@busypeople/ui/components/qr-scanner';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor } from 'storybook/test';

const meta: Meta<typeof QrScanner> = {
    args: { onScan: fn() },
    component: QrScanner,
    tags: ['autodocs'],
    title: 'UI/QrScanner',
};

export default meta;
type Story = StoryObj<typeof QrScanner>;

/** An image file: the SVG drawn on a canvas, as a PNG. */
async function png(svg: SVGSVGElement, size: number): Promise<File> {
    const url = URL.createObjectURL(
        new Blob([new XMLSerializer().serializeToString(svg)], {
            type: 'image/svg+xml',
        }),
    );
    try {
        const image = new Image(size, size);
        image.src = url;
        await image.decode();
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const context = canvas.getContext('2d')!;
        context.fillStyle = '#fff';
        context.fillRect(0, 0, size, size);
        context.drawImage(image, 0, 0, size, size);
        const blob = await new Promise<Blob>((resolve) =>
            canvas.toBlob((b) => resolve(b!), 'image/png'),
        );
        return new File([blob], 'code.png', { type: 'image/png' });
    } finally {
        URL.revokeObjectURL(url);
    }
}

/** Dropped on the zone, as from the desktop. */
function drop(zone: Element, file: File) {
    const data = new DataTransfer();
    data.items.add(file);
    zone.dispatchEvent(
        new DragEvent('drop', { bubbles: true, dataTransfer: data }),
    );
}

/**
 * On a computer: an image of the code, dropped here; what it holds is
 * read.
 */
export const ReadsADroppedImage: Story = {
    play: async ({ args, canvasElement }) => {
        const zone = canvasElement.querySelector(
            '[data-slot="qr-image-drop"]',
        )!;
        await expect(zone).toBeInTheDocument();
        const svg = canvasElement.querySelector('svg')!;
        drop(zone, await png(svg, 256));
        await waitFor(() =>
            expect(args.onScan).toHaveBeenCalledWith('hello-code'),
        );
    },
    render: (args) => (
        <div>
            <QrCode label="A code" size={256} value="hello-code" />
            <QrScanner {...args} />
        </div>
    ),
};

/** An image without a code: said. */
export const ImageWithoutCode: Story = {
    play: async ({ args, canvas, canvasElement }) => {
        const zone = canvasElement.querySelector(
            '[data-slot="qr-image-drop"]',
        )!;
        const blank = document.createElement('canvas');
        blank.width = 64;
        blank.height = 64;
        const blob = await new Promise<Blob>((resolve) =>
            blank.toBlob((b) => resolve(b!), 'image/png'),
        );
        drop(zone, new File([blob], 'blank.png', { type: 'image/png' }));
        await expect(
            await canvas.findByText('No QR code found in this image.'),
        ).toBeVisible();
        await expect(args.onScan).not.toHaveBeenCalled();
    },
};

/** The camera instead, a click away. */
export const SwitchesToTheCamera: Story = {
    play: async ({ canvas, canvasElement }) => {
        await userEvent.click(
            canvas.getByRole('button', { name: 'Use the camera instead' }),
        );
        await expect(
            canvasElement.querySelector('[data-slot="qr-image-drop"]'),
        ).toBeNull();
        await expect(
            canvas.getByRole('button', { name: 'Use an image instead' }),
        ).toBeVisible();
    },
};
