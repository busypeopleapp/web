import { CallPanel } from '@busypeople/ui/components/call-panel';
import { cn } from '@busypeople/ui/lib/utils';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor } from 'storybook/test';

const meta: Meta<typeof CallPanel> = {
    args: {
        camera: false,
        chat: 'Design team',
        encryptedChat: true,
        local: null,
        microphone: false,
        onLeave: fn(),
        onToggleCamera: fn(),
        onToggleMicrophone: fn(),
        people: [
            {
                avatar: <span>A</span>,
                key: 'alice/tab',
                name: 'Alice',
                speaking: true,
                video: false,
            },
            {
                avatar: <span>B</span>,
                key: 'bob/tab',
                name: 'Bob',
                speaking: false,
                video: false,
            },
        ],
        problem: 'unavailable',
        startedAt: new Date(Date.now() - 65_000).toISOString(),
        video: true,
    },
    component: CallPanel,
    title: 'UI/CallPanel',
};

export default meta;
type Story = StoryObj<typeof CallPanel>;

/**
 * In a call without media yet: said so, with the encryption note; the
 * user leaves.
 */
export const WithoutMedia: Story = {
    play: async ({ args, canvas }) => {
        await expect(
            canvas.getByText(/This call has no audio or video/),
        ).toBeInTheDocument();
        await expect(
            canvas.getByText(/Calls are encrypted to the server/),
        ).toBeInTheDocument();
        // Started 65 s before the stories loaded: a few more by now.
        await expect(canvas.getByText(/^1:[01]\d$/)).toBeInTheDocument();
        await expect(canvas.getByRole('button', { name: 'Alice' })).toHaveClass(
            'ring-2',
        );
        await expect(
            canvas.queryByRole('button', { name: 'End for everyone' }),
        ).toBeNull();
        await userEvent.click(canvas.getByRole('button', { name: 'Leave' }));
        await expect(args.onLeave).toHaveBeenCalled();
    },
};

/** Moves to another corner. */
export const Corners: Story = {
    args: { onEnd: fn() },
    play: async ({ canvas }) => {
        const panel = canvas.getByRole('region', { name: 'Call' });
        await expect(panel).toHaveClass('right-4');
        await userEvent.click(
            canvas.getByRole('button', { name: 'Move to another corner' }),
        );
        await expect(panel).toHaveClass('left-4');
        await expect(
            canvas.getByRole('button', { name: 'End for everyone' }),
        ).toBeInTheDocument();
    },
};

/** The browser refuses to play the sound: turned on when asked. */
export const SoundBlocked: Story = {
    args: {
        people: [
            {
                avatar: <span>A</span>,
                key: 'alice/tab',
                name: 'Alice',
                speaking: false,
                stream: new MediaStream(),
                video: false,
            },
        ],
        problem: null,
    },
    beforeEach: () => {
        const own = HTMLMediaElement.prototype.play;
        HTMLMediaElement.prototype.play = () =>
            Promise.reject(new DOMException('Blocked', 'NotAllowedError'));
        return () => {
            HTMLMediaElement.prototype.play = own;
        };
    },
    play: async ({ canvas }) => {
        const button = await canvas.findByRole('button', {
            name: 'Turn on sound',
        });
        // Still refused: still offered.
        await userEvent.click(button);
        await expect(button).toBeInTheDocument();
        HTMLMediaElement.prototype.play = () => Promise.resolve();
        await userEvent.click(button);
        await waitFor(() => expect(button).not.toBeInTheDocument());
    },
};

/** Someone from outside the workspace: said on their tile. */
export const WithGuest: Story = {
    args: {
        people: [
            {
                avatar: <span>J</span>,
                external: true,
                key: 'joe/tab',
                name: 'Joe',
                speaking: false,
                video: false,
            },
        ],
        problem: null,
    },
    play: async ({ canvas }) => {
        await expect(
            canvas.getByRole('button', { name: 'Joe (external)' }),
        ).toBeVisible();
    },
};

/**
 * Alice shares her screen: its tile is large, with a full-screen button;
 * this tab shares nothing and can start.
 */
export const ScreenShared: Story = {
    args: {
        camera: false,
        featured: 'alice/tab#screen',
        note: 'Alice is now sharing their screen.',
        onToggleScreen: fn(),
        people: [
            {
                avatar: null,
                key: 'alice/tab#screen',
                name: 'Alice’s screen',
                screen: true,
                speaking: false,
                stream: new MediaStream(),
                video: true,
            },
            {
                avatar: <span>A</span>,
                key: 'alice/tab',
                name: 'Alice',
                speaking: false,
                video: false,
            },
        ],
        problem: null,
    },
    play: async ({ args, canvas }) => {
        await expect(
            canvas.getByRole('button', { name: 'Full screen' }),
        ).toBeInTheDocument();
        await expect(
            canvas.getByText('Alice is now sharing their screen.'),
        ).toBeInTheDocument();
        await userEvent.click(
            canvas.getByRole('button', { name: 'Share your screen' }),
        );
        await expect(args.onToggleScreen).toHaveBeenCalled();
    },
};

/** This tab shares its screen: said so, and the button stops it. */
export const Sharing: Story = {
    args: { onToggleScreen: fn(), problem: null, sharing: true },
    play: async ({ canvas }) => {
        await expect(
            canvas.getByText('You are sharing your screen.'),
        ).toBeInTheDocument();
        await expect(
            canvas.getByRole('button', { name: 'Stop sharing your screen' }),
        ).toHaveAttribute('aria-pressed', 'true');
    },
};

/** An audio call: no screen to share. */
export const AudioCall: Story = {
    args: { onToggleScreen: fn(), video: false },
    play: async ({ canvas }) => {
        await expect(
            canvas.queryByRole('button', { name: 'Share your screen' }),
        ).toBeNull();
    },
};

/**
 * The big window: with no camera on, everyone in a grid;
 * Escape brings the small panel back.
 */
export const Expanded: Story = {
    args: { featured: 'alice/tab', onPin: fn(), problem: null },
    play: async ({ args, canvas }) => {
        const panel = canvas.getByRole('region', { name: 'Call' });
        await userEvent.click(
            canvas.getByRole('button', { name: 'Expand the call' }),
        );
        await expect(panel).toHaveAttribute('data-expanded', 'true');
        await expect(panel).toHaveClass('inset-0');
        await expect(
            canvas.queryByRole('button', { name: 'Move to another corner' }),
        ).toBeNull();
        // No camera on: everyone in a grid. Bob picked: he's pinned.
        await userEvent.click(canvas.getByRole('button', { name: 'Bob' }));
        await expect(args.onPin).toHaveBeenCalledWith('bob/tab');
        await userEvent.keyboard('{Escape}');
        await expect(panel).not.toHaveAttribute('data-expanded');
        await expect(panel).toHaveClass('w-80');
    },
};

/**
 * The call's chat beside the video in the big window: shown at first,
 * hidden and shown again; never in the small panel.
 */
export const WithChat: Story = {
    args: {
        problem: null,
        side: <p>Thread of the call</p>,
    },
    play: async ({ canvas }) => {
        await expect(canvas.queryByText('Thread of the call')).toBeNull();
        await userEvent.click(
            canvas.getByRole('button', { name: 'Expand the call' }),
        );
        await expect(
            canvas.getByRole('complementary', { name: 'Call chat' }),
        ).toHaveTextContent('Thread of the call');
        // The video stays in view beside (or above) the chat.
        await expect(canvas.getByRole('button', { name: 'Bob' })).toBeVisible();
        await userEvent.click(
            canvas.getByRole('button', { name: 'Hide the chat' }),
        );
        await expect(canvas.queryByText('Thread of the call')).toBeNull();
        await userEvent.click(
            canvas.getByRole('button', { name: 'Show the chat' }),
        );
        await expect(
            canvas.getByText('Thread of the call'),
        ).toBeInTheDocument();
    },
};

/**
 * The small panel: the call's chat button says how many messages it has,
 * and opens the big window with the chat.
 */
export const ChatButton: Story = {
    args: {
        problem: null,
        side: <p>Thread of the call</p>,
        sideCount: 3,
    },
    play: async ({ canvas }) => {
        await userEvent.click(
            canvas.getByRole('button', {
                name: 'Open the call chat (3 messages)',
            }),
        );
        await expect(
            canvas.getByRole('region', { name: 'Call' }),
        ).toHaveAttribute('data-expanded', 'true');
        await expect(
            canvas.getByRole('complementary', { name: 'Call chat' }),
        ).toHaveTextContent('Thread of the call');
    },
};

/** A drawn camera, as this tab's own. */
const ownCamera = () => {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 36;
    canvas.getContext('2d')!.fillRect(0, 0, 64, 36);
    return canvas.captureStream(5);
};

/**
 * The big window, a shared screen in it: one's own camera, in a corner,
 * leaves "Full screen" to click.
 */
export const FullScreenBesideOwnCamera: Story = {
    args: { ...ScreenShared.args, camera: true, local: ownCamera() },
    play: async ({ canvas }) => {
        await userEvent.click(
            canvas.getByRole('button', { name: 'Expand the call' }),
        );
        const button = canvas.getByRole('button', { name: 'Full screen' });
        const own = canvas.getByRole('button', { name: 'You' });
        const at = button.getBoundingClientRect();
        // What a click there reaches.
        const top = document.elementFromPoint(
            at.left + at.width / 2,
            at.top + at.height / 2,
        );
        await expect(button.contains(top)).toBe(true);
        await expect(own.getBoundingClientRect().top).toBeGreaterThan(
            at.bottom,
        );
    },
};

/** The big window: picking one's own camera pins it large. */
export const PinsSelf: Story = {
    args: { camera: true, local: ownCamera(), onPin: fn(), problem: null },
    play: async ({ args, canvas }) => {
        await userEvent.click(
            canvas.getByRole('button', { name: 'Expand the call' }),
        );
        await userEvent.click(canvas.getByRole('button', { name: 'You' }));
        await expect(args.onPin).toHaveBeenCalledWith('self');
    },
};

/**
 * Pinned: one's own camera fills the window, everyone else in the row;
 * picking someone pins them, picking oneself again unpins.
 */
export const SelfPinned: Story = {
    args: {
        camera: true,
        featured: 'self',
        local: ownCamera(),
        onPin: fn(),
        problem: null,
    },
    play: async ({ args, canvas }) => {
        await userEvent.click(
            canvas.getByRole('button', { name: 'Expand the call' }),
        );
        // Large only: no small copy in the corner.
        await expect(
            canvas.getAllByRole('button', { name: 'You' }),
        ).toHaveLength(1);
        await userEvent.click(canvas.getByRole('button', { name: 'Alice' }));
        await expect(args.onPin).toHaveBeenCalledWith('alice/tab');
        await userEvent.click(canvas.getByRole('button', { name: 'You' }));
        await expect(args.onPin).toHaveBeenCalledWith(null);
    },
};

/** The call as the page itself: always big, nothing to shrink or move. */
export const Page: Story = {
    args: { encryptedChat: false, layout: 'page', problem: null },
    decorators: [
        (Story) => (
            <div className={cn('h-120')}>
                <Story />
            </div>
        ),
    ],
    play: async ({ canvas }) => {
        const panel = canvas.getByRole('region', { name: 'Call' });
        await expect(panel).not.toHaveClass('fixed');
        await expect(panel).toHaveAttribute('data-expanded');
        for (const name of [
            'Shrink the call',
            'Expand the call',
            'Move to another corner',
        ]) {
            await expect(canvas.queryByRole('button', { name })).toBeNull();
        }
        await userEvent.keyboard('{Escape}');
        await expect(panel).toHaveAttribute('data-expanded');
        await expect(
            canvas.getByRole('button', { name: 'Leave' }),
        ).toBeVisible();
    },
};

/** Alone with a bot in an audio call: the stage shows the user, never empty. */
export const PageAlone: Story = {
    args: {
        bots: <p>Memo is listening</p>,
        encryptedChat: false,
        layout: 'page',
        people: [],
        problem: null,
        selfAvatar: <span>J</span>,
        side: <p>Thread of the call</p>,
        video: false,
    },
    decorators: Page.decorators,
    play: async ({ canvas }) => {
        const own = canvas.getByRole('group', { name: 'You' });
        await expect(own).toHaveTextContent('J');
        await expect(own).toBeVisible();
        await expect(canvas.getByText('Memo is listening')).toBeVisible();
    },
};

/** Alone with one's camera on: it fills the stage, with no small copy. */
export const PageAloneWithCamera: Story = {
    args: {
        ...PageAlone.args,
        camera: true,
        local: ownCamera(),
        video: true,
    },
    decorators: Page.decorators,
    play: async ({ canvas }) => {
        await expect(canvas.queryByRole('group', { name: 'You' })).toBeNull();
        const own = canvas.getAllByRole('button', { name: 'You' });
        await expect(own).toHaveLength(1);
        await expect(own[0]).toHaveClass('h-full');
    },
};
