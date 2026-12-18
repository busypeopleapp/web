import * as React from 'react';

import type { FilesApi } from '@busypeople/server/client/api';
import APIContext from '@busypeople/ui/hooks/api/context';
import apiDefault from '@busypeople/ui/hooks/api/default';
import useUploads from '@busypeople/ui/hooks/chats/use-uploads';
import PublicSettingsContext from '@busypeople/ui/hooks/public-settings/context';
import WorkspaceContext, {
    type Workspace,
} from '@busypeople/ui/hooks/workspace/context';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor } from 'storybook/test';

const calls = { deleted: [] as string[], registered: [] as string[] };
let next = 0;

const api = {
    filesIdContentPut: (
        _w: string,
        _id: string,
        options: { onUploadProgress?: (e: object) => void },
    ) => {
        options.onUploadProgress?.({ loaded: 5, total: 10 });
        return Promise.resolve({ data: {} });
    },
    filesIdDelete: (_w: string, id: string) => {
        calls.deleted.push(id);
        return Promise.resolve({});
    },
    filesPost: (_w: string, input: { chat: string; name: string }) => {
        calls.registered.push(`${input.chat}:${input.name}`);
        if (input.name === 'refused.exe') {
            return Promise.reject({
                response: {
                    data: { message: 'no', type: 'UnsupportedMediaType' },
                    status: 415,
                },
            });
        }
        return Promise.resolve({ data: { id: `f${++next}` } });
    },
} as unknown as FilesApi;

const Harness = () => {
    const uploads = useUploads('c');
    const file = (name: string, size = 10) =>
        new File(['x'.repeat(size)], name, { type: 'text/plain' });
    return (
        <div>
            <ul>
                {uploads.uploads.map((u) => (
                    <li key={u.key}>
                        {`${u.name}: ${u.status} ${u.failure ?? ''}`}
                        <button
                            type="button"
                            onClick={() => uploads.remove(u.key)}
                        >
                            remove {u.name}
                        </button>
                    </li>
                ))}
            </ul>
            <span data-testid="ids">{uploads.fileIds.join(',')}</span>
            <button
                type="button"
                onClick={() =>
                    uploads.add([
                        file('a.txt'),
                        file('big.txt', 200),
                        file('refused.exe'),
                        file('b.txt'),
                    ])
                }
            >
                add
            </button>
            <button type="button" onClick={() => uploads.add([file('c.txt')])}>
                add one more
            </button>
        </div>
    );
};

const meta: Meta<typeof Harness> = {
    component: Harness,
    decorators: [
        (Story) => (
            <APIContext.Provider value={{ ...apiDefault, files: api }}>
                <PublicSettingsContext.Provider
                    value={
                        {
                            get: (key: string) =>
                                key === 'files.max_upload_size'
                                    ? '100'
                                    : undefined,
                        } as React.ContextType<typeof PublicSettingsContext>
                    }
                >
                    <WorkspaceContext.Provider
                        value={{
                            ready: true,
                            workspace: { id: 'w' } as Workspace,
                        }}
                    >
                        <Story />
                    </WorkspaceContext.Provider>
                </PublicSettingsContext.Provider>
            </APIContext.Provider>
        ),
    ],
    title: 'Hooks/useUploads',
};

export default meta;
type Story = StoryObj<typeof Harness>;

/**
 * Files upload for the chat at once; one too large or refused says why;
 * one taken out is deleted.
 */
export const Uploads: Story = {
    play: async ({ canvas }) => {
        await userEvent.click(canvas.getByRole('button', { name: 'add' }));
        await waitFor(() =>
            expect(canvas.getByTestId('ids')).toHaveTextContent('f1,f2'),
        );
        await expect(
            canvas.getByText('big.txt: failed too-large'),
        ).toBeVisible();
        await expect(
            canvas.getByText('refused.exe: failed type'),
        ).toBeVisible();
        await expect(calls.registered).toEqual([
            'c:a.txt',
            'c:refused.exe',
            'c:b.txt',
        ]);
        await userEvent.click(
            canvas.getByRole('button', { name: 'remove a.txt' }),
        );
        await expect(calls.deleted).toEqual(['f1']);
        await expect(canvas.getByTestId('ids')).toHaveTextContent('f2');
    },
};
