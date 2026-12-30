import { createRoot, type Root } from 'react-dom/client';

import {
    type IChatReminder,
    useCreateReminder,
} from '@busypeople/app/pages/workspace/chats/use-create-reminder';
import type { DocumentsPostReminderInput } from '@busypeople/server/client/api';
import APIContext, { type IAPIValue } from '@busypeople/ui/hooks/api/context';
import apiDefault from '@busypeople/ui/hooks/api/default';
import WorkspaceContext, {
    type Workspace,
} from '@busypeople/ui/hooks/workspace/context';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';

const LONG = Array.from({ length: 60 }, (_, i) => `word${i}`).join(' ');

let root: Root;
let container: HTMLElement;

beforeEach(() => {
    container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
});
afterEach(() => {
    root.unmount();
    container.remove();
});

function Setter({ note, privateChat }: { note: string; privateChat: boolean }) {
    const create = useCreateReminder('c1', privateChat);
    const reminder: IChatReminder = { date: '2099-12-03', note, time: null };
    return <button onClick={() => void create(reminder)}>Set</button>;
}

/** Sets a reminder in a chat; what the server gets. `status`: of its GET. */
async function set(note: string, { privateChat = false, status = 404 } = {}) {
    const post = vi.fn((_: string, input: DocumentsPostReminderInput) =>
        Promise.resolve({ data: input }),
    );
    const get = vi.fn(() =>
        Promise.reject(
            Object.assign(new Error('no'), { response: { status } }),
        ),
    );
    const api = {
        ...apiDefault,
        documents: {
            ...apiDefault.documents,
            documentsRemindersPost: post,
            documentsRemindersReminderIdGet: get,
        },
    } as unknown as IAPIValue;
    root.render(
        <APIContext.Provider value={api}>
            <WorkspaceContext.Provider
                value={{ ready: true, workspace: { id: 'w1' } as Workspace }}
            >
                <Setter note={note} privateChat={privateChat} />
            </WorkspaceContext.Provider>
        </APIContext.Provider>,
    );
    await page.getByRole('button', { name: 'Set' }).click();
    await expect.poll(() => post.mock.calls.length).toBe(1);
    return { get, input: post.mock.calls[0][1] };
}

describe('A reminder set in a chat', () => {
    it('always says its description, even empty', async () => {
        const { get, input } = await set('Call Ann');
        expect(input).toMatchObject({ description: '', note: 'Call Ann' });
        expect(get).not.toHaveBeenCalled();
    });

    it('keeps a long text whole, under a short title', async () => {
        const { input } = await set(LONG);
        expect(input.description).toBe(LONG);
        expect(input.note!.length).toBeLessThanOrEqual(140);
        expect(input.note).toMatch(/word\d+…$/);
    });

    it('gives an older server the whole text as the note', async () => {
        const { input } = await set(LONG, { status: 405 });
        expect(input.note).toBe(LONG);
        expect(input.description).toBeUndefined();
    });

    it('sends no text of a private chat', async () => {
        const { input } = await set(LONG, { privateChat: true });
        expect(input).toMatchObject({ description: '' });
        expect(input.note).toBeUndefined();
    });
});
