import type { FilesApi } from '@busypeople/server/client/api';
import { MemberPicture } from '@busypeople/ui/components/member-picture';
import APIContext from '@busypeople/ui/hooks/api/context';
import apiDefault from '@busypeople/ui/hooks/api/default';
import WorkspaceSettingsContext from '@busypeople/ui/hooks/workspace-settings/context';
import workspaceSettingsDefault from '@busypeople/ui/hooks/workspace-settings/default';
import WorkspaceContext, {
    type Workspace,
} from '@busypeople/ui/hooks/workspace/context';

import type { Decorator, Meta, StoryObj } from '@storybook/react-vite';
import { expect, waitFor } from 'storybook/test';

/**
 * A picture's bytes: a 1×1 PNG, ready (a canvas is encoded in the
 * browser's idle time, over a second on a busy machine).
 */
const PNG = Uint8Array.from(
    atob(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
    ),
    (c) => c.charCodeAt(0),
);

/** Downloads answered when `release` is called (or fail with `fail`). */
function controlledFiles(fail = false) {
    let release = () => undefined as void;
    const ready = new Promise<void>((resolve) => {
        release = resolve;
    });
    const files = {
        filesIdVariantsKindWidthGet: async () => {
            await ready;
            if (fail) throw new Error('not found');
            return { data: new Blob([PNG], { type: 'image/png' }) };
        },
    } as unknown as FilesApi;
    return { files, release };
}

/** Around a story: the API, its workspace, and its settings. */
function withContext(
    files: FilesApi,
    memberPictures = true,
    workspace = 'workspace-pictures',
): Decorator {
    return (Story) => (
        <APIContext.Provider value={{ ...apiDefault, files }}>
            <WorkspaceContext.Provider
                value={{
                    ready: true,
                    workspace: { id: workspace } as Workspace,
                }}
            >
                <WorkspaceSettingsContext.Provider
                    value={{ ...workspaceSettingsDefault, memberPictures }}
                >
                    <Story />
                </WorkspaceSettingsContext.Provider>
            </WorkspaceContext.Provider>
        </APIContext.Provider>
    );
}

const meta: Meta<typeof MemberPicture> = {
    args: { colorKey: 'user-1', name: 'Ada Lovelace', size: 'lg' },
    component: MemberPicture,
    tags: ['autodocs'],
    title: 'UI/MemberPicture',
};

export default meta;
type Story = StoryObj<typeof MemberPicture>;

const loading = controlledFiles();

/**
 * Downloading: its color, the initials faint and a spinner; then the
 * picture fades in as they fade out.
 */
export const LoadsThenFadesIn: Story = {
    args: { picture: { color: '#1f6f50', id: 'picture-1' } },
    decorators: [withContext(loading.files)],
    play: async ({ canvasElement }) => {
        const root = canvasElement.querySelector<HTMLElement>(
            '[data-slot="member-picture"]',
        )!;
        await expect(root).toHaveAttribute('data-state', 'loading');
        await expect(root.style.backgroundColor).toBe('rgb(31, 111, 80)');
        await expect(
            canvasElement.querySelector('[data-slot="member-picture-loading"]'),
        ).toBeInTheDocument();
        loading.release();
        const image = await waitFor(() => {
            const img = canvasElement.querySelector<HTMLImageElement>(
                '[data-slot="member-picture-image"]',
            );
            expect(img).not.toBeNull();
            return img!;
        });
        // It shows once the browser has loaded it, however long that takes.
        await image.decode();
        await waitFor(() =>
            expect(root).toHaveAttribute('data-state', 'loaded'),
        );
        await expect(image).toHaveClass('opacity-100');
        await expect(
            canvasElement.querySelector('[data-slot="member-picture-loading"]'),
        ).toBeNull();
    },
};

/** No picture: the initials, on the color of the user id. */
export const WithoutPicture: Story = {
    decorators: [withContext(controlledFiles().files)],
    play: async ({ canvasElement }) => {
        await expect(
            canvasElement.querySelector('[data-slot="avatar-fallback"]'),
        ).toHaveTextContent('AL');
        await expect(
            canvasElement.querySelector('[data-slot="member-picture"]'),
        ).toBeNull();
    },
};

/** Pictures turned off in the workspace: the initials, even with one. */
export const PicturesOff: Story = {
    args: { picture: { color: '#1f6f50', id: 'picture-2' } },
    decorators: [withContext(controlledFiles().files, false)],
    play: async ({ canvasElement }) => {
        await expect(
            canvasElement.querySelector('[data-slot="member-picture"]'),
        ).toBeNull();
        await expect(
            canvasElement.querySelector('[data-slot="avatar-fallback"]'),
        ).toHaveTextContent('AL');
    },
};

const failing = controlledFiles(true);

/** It can't be downloaded: the initials, on the picture's color. */
export const DownloadFails: Story = {
    args: { picture: { color: '#1f6f50', id: 'picture-3' } },
    decorators: [withContext(failing.files, true, 'workspace-failing')],
    play: async ({ canvasElement }) => {
        failing.release();
        await waitFor(() =>
            expect(
                canvasElement.querySelector('[data-slot="avatar-fallback"]'),
            ).toHaveClass('text-white'),
        );
    },
};
