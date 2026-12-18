import { QrCode } from '@busypeople/ui/components/qr-code';

import type { Meta, StoryObj } from '@storybook/react-vite';
import jsQR from 'jsqr';
import { expect, waitFor } from 'storybook/test';

const meta: Meta<typeof QrCode> = {
    component: QrCode,
    tags: ['autodocs'],
    title: 'UI/QrCode',
};

export default meta;
type Story = StoryObj<typeof QrCode>;

/** Draws an SVG on a canvas and reads the QR code in it. */
async function decode(svg: SVGSVGElement, size: number): Promise<string> {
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
        const data = context.getImageData(0, 0, size, size);
        return jsQR(data.data, size, size)?.data ?? '';
    } finally {
        URL.revokeObjectURL(url);
    }
}

const CODE =
    'AZhRZq3yd0CJ3m7nV1p2zQ8bOq4sXa9cUeW0yTfKdLmNoPrStUvWxYz0123456789';

/** A link code: drawn, then read back exactly. */
export const RoundTrip: Story = {
    args: { label: 'Link code', size: 224, value: CODE },
    play: async ({ canvas }) => {
        const image = canvas.getByRole('img', { name: 'Link code' });
        await waitFor(() => expect(image.querySelector('svg')).not.toBeNull());
        await expect(await decode(image.querySelector('svg')!, 400)).toBe(CODE);
    },
};
