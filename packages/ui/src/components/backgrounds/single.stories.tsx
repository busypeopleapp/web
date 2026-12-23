import SingleBackground from '@busypeople/ui/backgrounds/single';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, waitFor } from 'storybook/test';

const meta: Meta<typeof SingleBackground> = {
    component: SingleBackground,
    decorators: [
        (Story) => (
            <>
                <Story />
                <h1>Sign in</h1>
            </>
        ),
    ],
    title: 'Backgrounds/Single',
};

export default meta;
type Story = StoryObj<typeof SingleBackground>;

/** What a canvas answers when asked for a context, put back after. */
let getContext = fn();
const contexts = (answer: () => null) => () => {
    const own = HTMLCanvasElement.prototype.getContext;
    getContext = fn(answer);
    HTMLCanvasElement.prototype.getContext =
        getContext as unknown as typeof own;
    return () => {
        HTMLCanvasElement.prototype.getContext = own;
    };
};

/** The page still there, on the plain background, without the animation. */
const keepsThePage: Story['play'] = async ({ canvas, canvasElement }) => {
    await waitFor(() => expect(getContext).toHaveBeenCalled());
    await waitFor(() =>
        expect(canvasElement.querySelector('canvas')).toBeNull(),
    );
    await expect(canvas.getByRole('heading')).toHaveTextContent('Sign in');
    await expect(canvasElement.querySelector('section')).toHaveClass(
        'bg-neutral-50',
    );
};

/** A browser with WebGL off, or without it. */
export const WithoutWebGL: Story = {
    beforeEach: contexts(() => null),
    play: keepsThePage,
};

/** The renderer failing for another reason. */
export const RendererFails: Story = {
    beforeEach: contexts(() => {
        throw new Error('The GPU process is gone');
    }),
    play: keepsThePage,
};
