import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router';

import {
    NewChannelDialog,
    NewGroupDialog,
} from '@busypeople/app/pages/workspace/chats/new-chat-dialogs';
import APIContext, { type IAPIValue } from '@busypeople/ui/hooks/api/context';
import apiDefault from '@busypeople/ui/hooks/api/default';
import E2EEContext, {
    type IE2EEValue,
} from '@busypeople/ui/hooks/e2ee/context';
import WorkspaceContext, {
    type Workspace,
} from '@busypeople/ui/hooks/workspace/context';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';

const BOT = {
    bot: { added_at: '2026-12-01T00:00:00Z', handle: 'helper' },
    email: '',
    first_name: 'Helper',
    is_admin: false,
    kind: 'bot',
    last_name: '',
    since: '2026-12-01T00:00:00Z',
    user_id: '019dc42a-dcd6-71e8-b8bc-2237aaca3dc1',
};
const ERROR = /Bots can’t be in a private channel/;

const create = vi.fn();
const search = vi.fn();
let root: Root;
let container: HTMLElement;

beforeEach(() => {
    create.mockReset().mockResolvedValue({ data: { id: 'c1' } });
    search.mockReset().mockResolvedValue({ data: { list: [BOT] } });
    container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
});
afterEach(() => {
    root.unmount();
    container.remove();
});

function render(Dialog: typeof NewChannelDialog) {
    const api = {
        ...apiDefault,
        chats: { chatsPost: create },
        ready: true,
        workspaces: {
            workspacesMembersBatchGet: () =>
                Promise.resolve({ data: { list: [BOT] } }),
            workspacesMembersGet: search,
        },
    } as unknown as IAPIValue;
    root.render(
        <MemoryRouter>
            <APIContext.Provider value={api}>
                <WorkspaceContext.Provider
                    value={{
                        ready: true,
                        workspace: { id: 'w1' } as Workspace,
                    }}
                >
                    <E2EEContext.Provider
                        value={{ status: 'ready' } as unknown as IE2EEValue}
                    >
                        <Dialog open onOpenChange={vi.fn()} />
                    </E2EEContext.Provider>
                </WorkspaceContext.Provider>
            </APIContext.Provider>
        </MemoryRouter>,
    );
}

/** The `kind` of members the last search asked for. */
const kind = () => search.mock.lastCall?.[10] as unknown;

async function choose(visibility: RegExp) {
    await page.getByRole('combobox', { name: 'Visibility' }).click();
    await page.getByRole('option', { name: visibility }).click();
}

async function pickBot() {
    await page.getByRole('textbox', { name: 'Members' }).fill('helper');
    await page.getByRole('button', { name: /@helper/ }).click();
    // Its badge, once its name is read.
    await expect
        .element(page.getByRole('list', { name: 'Picked people' }))
        .toHaveTextContent('Helper Bot');
}

describe('NewChannelDialog', () => {
    it.each([
        ['public', /^Public/],
        ['closed', /^Closed/],
    ])('adds a bot to a %s channel', async (visibility, option) => {
        render(NewChannelDialog);
        await page.getByRole('textbox', { name: 'Name' }).fill('Support');
        await choose(option);
        await pickBot();
        expect(kind()).toBeUndefined();
        await page.getByRole('button', { name: 'Create' }).click();
        await expect.poll(() => create.mock.calls.length).toBe(1);
        expect(create.mock.calls[0][1]).toEqual({
            kind: 'channel',
            members: [BOT.user_id],
            members_can_invite: false,
            name: 'Support',
            visibility,
        });
    });

    it('refuses a bot picked before making it private', async () => {
        render(NewChannelDialog);
        await page.getByRole('textbox', { name: 'Name' }).fill('Support');
        await pickBot();
        await choose(/^Private/);
        await expect.element(page.getByText(ERROR)).toBeVisible();
        await page.getByRole('button', { name: 'Create' }).click();
        expect(create).not.toHaveBeenCalled();

        await choose(/^Closed/);
        await expect.element(page.getByText(ERROR)).not.toBeInTheDocument();
        await choose(/^Private/);
        await expect.element(page.getByText(ERROR)).toBeVisible();
        await page.getByRole('button', { name: 'Remove' }).click();
        await expect.element(page.getByText(ERROR)).not.toBeInTheDocument();
    });

    it('offers people only in a private one', async () => {
        render(NewChannelDialog);
        await choose(/^Private/);
        await page.getByRole('textbox', { name: 'Members' }).fill('helper');
        await expect.poll(kind).toBe('person');
        await expect.element(page.getByText('No member found.')).toBeVisible();
    });
});

describe('NewGroupDialog', () => {
    it('offers people only', async () => {
        render(NewGroupDialog);
        await page.getByRole('textbox', { name: 'People' }).fill('helper');
        await expect.poll(kind).toBe('person');
    });
});
