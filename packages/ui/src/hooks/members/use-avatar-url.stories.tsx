import * as React from 'react';

import type { FilesApi } from '@busypeople/server/client/api';
import APIContext from '@busypeople/ui/hooks/api/context';
import apiDefault from '@busypeople/ui/hooks/api/default';
import useAvatarURL from '@busypeople/ui/hooks/members/use-avatar-url';
import WorkspaceContext, {
    type Workspace,
} from '@busypeople/ui/hooks/workspace/context';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor } from 'storybook/test';

/** A workspace's files API: a picture, whatever is asked. */
const filesOf = () => ({
    filesIdContentGet: fn(() =>
        Promise.resolve({ data: new Blob(['picture'], { type: 'image/png' }) }),
    ),
    filesIdVariantsKindWidthGet: fn(() =>
        Promise.resolve({ data: new Blob(['picture'], { type: 'image/png' }) }),
    ),
});
const filesA = filesOf();
const filesB = filesOf();

/** A workspace's tree: its API and workspace around what it shows. */
function Tree({
    children,
    files,
    workspace,
}: React.PropsWithChildren<{ files: object; workspace: string }>) {
    return (
        <APIContext.Provider
            value={{
                ...apiDefault,
                files: files as unknown as FilesApi,
                ready: true,
            }}
        >
            <WorkspaceContext.Provider
                value={{
                    ready: true,
                    workspace: { id: workspace } as Workspace,
                }}
            >
                {children}
            </WorkspaceContext.Provider>
        </APIContext.Provider>
    );
}

/** A member's picture, once asked for. */
function Picture({ id, name }: { id?: string; name: string }) {
    const { url } = useAvatarURL(id, 'full');
    return <output aria-label={name}>{url ? 'shown' : 'none'}</output>;
}

/** Workspace A's picture asked only once B's tree is in the page. */
function TwoTrees() {
    const [asked, setAsked] = React.useState(false);
    return (
        <>
            <Tree files={filesA} workspace="wA">
                <button type="button" onClick={() => setAsked(true)}>
                    Show A
                </button>
                <Picture id={asked ? 'pic-a' : undefined} name="A" />
            </Tree>
            <Tree files={filesB} workspace="wB">
                <Picture id="pic-b" name="B" />
            </Tree>
        </>
    );
}

const meta: Meta<typeof TwoTrees> = {
    component: TwoTrees,
    title: 'Hooks/useAvatarURL',
};

export default meta;
type Story = StoryObj<typeof TwoTrees>;

/**
 * Two workspaces' trees in one page (the desktop app): a member of A's
 * picture is downloaded with A's API (its session), even with B's tree
 * mounted after A's.
 */
export const EachWorkspaceItsOwnAPI: Story = {
    beforeEach: () => {
        for (const files of [filesA, filesB]) {
            files.filesIdContentGet.mockClear();
            files.filesIdVariantsKindWidthGet.mockClear();
        }
    },
    play: async ({ canvas }) => {
        await waitFor(() =>
            expect(canvas.getByRole('status', { name: 'B' })).toHaveTextContent(
                'shown',
            ),
        );
        await userEvent.click(canvas.getByRole('button', { name: 'Show A' }));
        await waitFor(() =>
            expect(canvas.getByRole('status', { name: 'A' })).toHaveTextContent(
                'shown',
            ),
        );
        await expect(filesA.filesIdContentGet).toHaveBeenCalledOnce();
        await expect(filesA.filesIdContentGet).toHaveBeenCalledWith(
            'wA',
            'pic-a',
            expect.anything(),
        );
        await expect(filesB.filesIdContentGet).toHaveBeenCalledOnce();
        await expect(filesB.filesIdContentGet).toHaveBeenCalledWith(
            'wB',
            'pic-b',
            expect.anything(),
        );
    },
};
