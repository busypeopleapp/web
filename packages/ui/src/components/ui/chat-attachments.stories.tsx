import * as React from 'react';

import MemoryStorage from '@busypeople/lib/storage/MemoryStorage';
import Storage from '@busypeople/lib/storage/Storage';
import type { FilesApi } from '@busypeople/server/client/api';
import {
    ChatAttachments,
    ChatVoiceMessage,
} from '@busypeople/ui/components/chat-attachments';
import APIContext from '@busypeople/ui/hooks/api/context';
import apiDefault from '@busypeople/ui/hooks/api/default';
import PublicSettingsContext from '@busypeople/ui/hooks/public-settings/context';
import StorageContext from '@busypeople/ui/hooks/storage/context';
import WorkspaceContext, {
    type Workspace,
} from '@busypeople/ui/hooks/workspace/context';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';

// A 1×1 PNG.
const PNG = Uint8Array.from(
    atob(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
    ),
    (c) => c.charCodeAt(0),
);

const downloads: string[] = [];

const withFiles = (Story: React.ComponentType) => (
    <APIContext.Provider
        value={{
            ...apiDefault,
            files: {
                filesIdContentGet: (_w: string, id: string) => {
                    downloads.push(`content:${id}`);
                    return Promise.resolve({
                        data: new Blob([PNG], { type: 'image/png' }),
                    });
                },
                filesIdVariantsKindWidthGet: (
                    _w: string,
                    id: string,
                    _kind: string,
                    width: number,
                ) => {
                    downloads.push(`thumbnail:${id}:${width}`);
                    return Promise.resolve({
                        data: new Blob([PNG], { type: 'image/png' }),
                    });
                },
            } as unknown as FilesApi,
        }}
    >
        <WorkspaceContext.Provider
            value={{
                ready: true,
                workspace: { id: 'attachments' } as Workspace,
            }}
        >
            {/* The server makes thumbnails 128 and 512 pixels wide. */}
            <PublicSettingsContext.Provider
                value={{
                    get: (key) =>
                        ({
                            'files.thumbnail_widths': '128,512',
                            'files.thumbnails_enabled': 'true',
                        })[key],
                    mailingEnabled: false,
                    pdfEnabled: false,
                    ready: true,
                    realtimeEnabled: true,
                    refresh: () => undefined,
                    settings: [],
                }}
            >
                <Story />
            </PublicSettingsContext.Provider>
        </WorkspaceContext.Provider>
    </APIContext.Provider>
);

const file = (id: string, name: string, mime_type: string) => ({
    height: 600,
    id,
    mime_type,
    name,
    size: 2048,
    width: 800,
});

const meta: Meta<typeof ChatAttachments> = {
    component: ChatAttachments,
    decorators: [withFiles],
    title: 'UI/ChatAttachments',
};

export default meta;
type Story = StoryObj<typeof ChatAttachments>;

/**
 * Images as thumbnails, opening a viewer with the next and previous ones;
 * other files to download.
 */
export const ImagesAndFiles: Story = {
    args: {
        files: [
            file('i1', 'first.png', 'image/png'),
            file('i2', 'second.png', 'image/png'),
            file('f1', 'report.pdf', 'application/pdf'),
        ],
    },
    play: async ({ canvas, canvasElement }) => {
        await waitFor(() =>
            expect(canvas.getByAltText('first.png')).toBeInTheDocument(),
        );
        // Shown 480 wide: the 512 thumbnail, the smallest that covers it.
        await expect(downloads).toContain('thumbnail:i1:512');
        await userEvent.click(
            canvas.getByRole('button', { name: 'Open first.png' }),
        );
        const dialog = await within(
            canvasElement.ownerDocument.body,
        ).findByRole('dialog');
        await waitFor(() =>
            expect(within(dialog).getByText('first.png')).toBeVisible(),
        );
        await userEvent.click(
            within(dialog).getByRole('button', { name: /Next/ }),
        );
        await waitFor(() =>
            expect(within(dialog).getByText('second.png')).toBeVisible(),
        );
        await expect(
            within(dialog).getByRole('button', { name: /Next/ }),
        ).toBeDisabled();
        await userEvent.click(
            within(dialog).getByRole('button', { name: 'Close' }),
        );
        await waitFor(() =>
            expect(canvas.getByText('report.pdf')).toBeVisible(),
        );
        // Once the viewer has closed, the page is reachable again.
        await userEvent.click(
            await canvas.findByRole('button', { name: 'Download report.pdf' }),
        );
        await waitFor(() => expect(downloads).toContain('content:f1'));
    },
};

/** An image no wider than any thumbnail: the file itself, asked once. */
export const SmallImage: Story = {
    args: { files: [{ ...file('s1', 'small.png', 'image/png'), width: 300 }] },
    play: async ({ canvas }) => {
        await waitFor(() =>
            expect(canvas.getByAltText('small.png')).toBeInTheDocument(),
        );
        await expect(downloads).toContain('content:s1');
        await expect(downloads.some((d) => d.startsWith('thumbnail:s1'))).toBe(
            false,
        );
    },
};

/** Videos load and play in the page on demand. */
export const Video: Story = {
    args: { files: [file('v1', 'clip.mp4', 'video/mp4')] },
    play: async ({ canvas, canvasElement }) => {
        await userEvent.click(
            canvas.getByRole('button', { name: /clip\.mp4/ }),
        );
        await waitFor(() =>
            expect(canvasElement.querySelector('video')).not.toBeNull(),
        );
        await expect(downloads).toContain('content:v1');
    },
};

/** A voice message: its waveform and length; the audio loads on play. */
export const Voice: Story = {
    play: async ({ canvas, canvasElement }) => {
        await expect(canvas.getByText('0:42')).toBeVisible();
        await expect(
            canvasElement.querySelectorAll('[data-slot="waveform"] span'),
        ).toHaveLength(64);
        await expect(downloads).not.toContain('content:a1');
        await userEvent.click(
            canvas.getByRole('button', { name: 'Playback speed: 1×' }),
        );
        await expect(
            canvas.getByRole('button', { name: 'Playback speed: 1.5×' }),
        ).toBeVisible();
        await userEvent.click(canvas.getByRole('button', { name: 'Play' }));
        await waitFor(() => expect(downloads).toContain('content:a1'));
        await waitFor(() =>
            expect(canvasElement.querySelector('audio')).not.toBeNull(),
        );
    },
    render: () => (
        <ChatVoiceMessage
            file={file('a1', 'voice.webm', 'audio/webm')}
            voice={{
                duration_ms: 42_000,
                waveform: Array.from({ length: 64 }, (_, i) => (i * 37) % 256),
            }}
        />
    ),
};

const speeds = new Storage(new MemoryStorage());

/**
 * The speed is the same for every voice message, and kept: those on
 * screen follow a change, and it's there again next time.
 */
export const SpeedIsKept: Story = {
    decorators: [
        (Story) => (
            <StorageContext.Provider value={speeds}>
                <Story />
            </StorageContext.Provider>
        ),
    ],
    play: async ({ canvas }) => {
        await userEvent.click(
            canvas.getAllByRole('button', { name: 'Playback speed: 1×' })[0],
        );
        // Both follow.
        await expect(
            canvas.getAllByRole('button', { name: 'Playback speed: 1.5×' }),
        ).toHaveLength(2);
        await expect(speeds.get('chats.voiceSpeed')).toBe(1.5);
        // Shown again: still 1.5×.
        await userEvent.click(canvas.getByRole('button', { name: 'remount' }));
        await expect(
            canvas.getAllByRole('button', { name: 'Playback speed: 1.5×' }),
        ).toHaveLength(2);
    },
    render: () => {
        const [key, setKey] = React.useState(0);
        const voice = { duration_ms: 3_000, waveform: [10, 200, 90] };
        return (
            <div key={key}>
                <button type="button" onClick={() => setKey((k) => k + 1)}>
                    remount
                </button>
                <ChatVoiceMessage
                    file={file('s1', 'one.webm', 'audio/webm')}
                    voice={voice}
                />
                <ChatVoiceMessage
                    file={file('s2', 'two.webm', 'audio/webm')}
                    voice={voice}
                />
            </div>
        );
    },
};
