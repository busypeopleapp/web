import * as React from 'react';

import type { CallBackground } from '@busypeople/lib/chats/call-setup';
import CameraEffectsProvider from '@busypeople/ui/hooks/calls/camera-provider';
import useCameraEffects from '@busypeople/ui/hooks/calls/use-camera-effects';
import { canRunEffects } from '@busypeople/ui/lib/call-effects';
import type { LocalMedia } from '@busypeople/ui/lib/call-local-media';
import { isDesktop } from '@busypeople/ui/lib/desktop';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent } from 'storybook/test';

const BLUR: CallBackground = { kind: 'blur', level: 2 };

/** A camera that takes what it's asked, and remembers it. */
const setProcessing = fn(() => Promise.resolve());
const media = { setProcessing } as unknown as LocalMedia;

/** Says whether effects run here, and puts a blur on the camera. */
function Harness() {
    const { apply, supported } = useCameraEffects();
    const [applied, setApplied] = React.useState<boolean | null>(null);
    return (
        <div>
            <p>Supported: {String(supported)}</p>
            <button
                type="button"
                onClick={() => void apply(media, BLUR, false).then(setApplied)}
            >
                Blur
            </button>
            {applied !== null && <p>Applied: {String(applied)}</p>}
        </div>
    );
}

const meta: Meta<typeof Harness> = {
    beforeEach: () => setProcessing.mockClear(),
    component: Harness,
    title: 'Hooks/useCameraEffects',
};

export default meta;
type Story = StoryObj<typeof Harness>;

/**
 * No `CameraEffectsProvider` (React Native): no effects, the camera as it
 * is, and a blur said not applied.
 */
export const NoneWithoutTheProvider: Story = {
    play: async ({ canvas }) => {
        await canvas.findByText('Supported: false');
        await userEvent.click(canvas.getByRole('button', { name: 'Blur' }));
        await canvas.findByText('Applied: false');
        await expect(setProcessing).toHaveBeenCalledWith({
            background: null,
            centered: false,
        });
    },
};

/**
 * With it (the web app and the desktop app): the browser's effects,
 * supported where it can run them, as before.
 */
export const TheBrowsersWithIt: Story = {
    decorators: [
        (Story) => (
            <CameraEffectsProvider>
                <Story />
            </CameraEffectsProvider>
        ),
    ],
    play: async ({ canvas }) => {
        await canvas.findByText(
            `Supported: ${String(isDesktop() && canRunEffects())}`,
        );
    },
};
