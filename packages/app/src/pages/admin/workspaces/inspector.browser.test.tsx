import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router';

import Workspaces from '@busypeople/app/pages/admin/workspaces/index';
import { WorkspaceInspector } from '@busypeople/app/pages/admin/workspaces/inspector';
import type { WorkspacesWorkspaceOutput } from '@busypeople/server/client/api';
import APIContext, { type IAPIValue } from '@busypeople/ui/hooks/api/context';
import apiDefault from '@busypeople/ui/hooks/api/default';
import I18NProvider from '@busypeople/ui/hooks/i18n/provider';

import { afterEach, describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';

const FRENCH = /Français/;
const ENGLISH = /English/;

/** A workspace as the routes giving its language return it. */
const workspace = {
    description: '',
    id: '01a265b9-4b57-75c1-abf9-0c0cb6cca739',
    locale: 'fr_FR',
    name: 'Acme',
    plan: null,
    slug: 'acme',
    state: 'active',
    storage: null,
    url: '',
} as unknown as WorkspacesWorkspaceOutput;

/** The same, as the routes leaving its language out return it. */
const bare = { ...workspace, locale: undefined };

/** An API whose list only has `workspace` when searched by its name. */
function fakeApi() {
    const calls = {
        create: vi.fn((_input: unknown) =>
            Promise.resolve({ data: workspace }),
        ),
        list: vi.fn((_range?: string, name?: string) =>
            Promise.resolve({
                data: { list: name === workspace.name ? [workspace] : [] },
                headers: {},
                status: 200,
            }),
        ),
        patch: vi.fn((_id: string, _input: unknown) =>
            Promise.resolve({ data: workspace }),
        ),
        read: vi.fn(() => Promise.resolve({ data: bare })),
        restore: vi.fn(() => Promise.resolve({ data: bare })),
    };
    const empty = () =>
        Promise.resolve({ data: { list: [] }, headers: {}, status: 200 });
    const value = {
        ...apiDefault,
        plans: { plansGet: empty },
        settings: {
            settingsKeyGet: () => Promise.resolve({ data: { value: '30' } }),
        },
        storages: { storagesGet: empty },
        workspaces: {
            workspacesGet: calls.list,
            workspacesIdGet: calls.read,
            workspacesIdPatch: calls.patch,
            workspacesIdRestorePost: calls.restore,
            workspacesPost: calls.create,
        },
    } as unknown as IAPIValue;
    return { ...calls, value };
}

let root: null | Root = null;
let host: HTMLElement | null = null;

function render(api: IAPIValue, children: React.ReactNode, url = '/') {
    host = document.createElement('div');
    document.body.append(host);
    root = createRoot(host);
    root.render(
        <MemoryRouter initialEntries={[url]}>
            <I18NProvider>
                <APIContext.Provider value={api}>
                    {children}
                </APIContext.Provider>
            </I18NProvider>
        </MemoryRouter>,
    );
}

/** The inspector alone, with what it gives back. */
function renderInspector(
    api: IAPIValue,
    shown: null | WorkspacesWorkspaceOutput,
) {
    const given = { onChanged: vi.fn(), onReload: vi.fn(), onSaved: vi.fn() };
    render(
        api,
        <WorkspaceInspector
            {...given}
            plans={[]}
            purgeDays={30}
            storages={[]}
            workspace={shown}
        />,
    );
    return given;
}

const language = () => page.getByRole('combobox', { name: 'Default language' });
const button = (name: string) =>
    page.getByRole('button', { exact: true, name });

async function pick(name: RegExp) {
    await language().click();
    await page.getByRole('option', { name }).click();
}

/** An error of the server, as axios gives it. */
const refusal = (status: number, data: object) =>
    Object.assign(new Error(String(status)), { response: { data, status } });

afterEach(() => {
    root?.unmount();
    host?.remove();
    root = null;
    host = null;
});

describe('WorkspaceInspector language', () => {
    it('leaves a new workspace to the instance default', async () => {
        const api = fakeApi();
        renderInspector(api.value, null);
        await expect.element(language()).toHaveTextContent('Instance default');
        await page.getByRole('textbox', { name: 'Name' }).fill('Acme');
        await button('Create').click();
        await vi.waitFor(() =>
            expect(api.create).toHaveBeenCalledExactlyOnceWith({
                name: 'Acme',
            }),
        );
    });

    it('creates a workspace in the language picked', async () => {
        const api = fakeApi();
        renderInspector(api.value, null);
        await page.getByRole('textbox', { name: 'Name' }).fill('Acme');
        await pick(FRENCH);
        await button('Create').click();
        await vi.waitFor(() =>
            expect(api.create).toHaveBeenCalledExactlyOnceWith({
                locale: 'fr_FR',
                name: 'Acme',
            }),
        );
    });

    it('shows the language and sends only its change', async () => {
        const api = fakeApi();
        renderInspector(api.value, workspace);
        await expect.element(language()).toHaveTextContent('🇫🇷 Français');
        await pick(ENGLISH);
        await button('Save').click();
        await vi.waitFor(() =>
            expect(api.patch).toHaveBeenCalledExactlyOnceWith(workspace.id, {
                locale: 'en_US',
            }),
        );
    });

    it('says on the field that the server refuses it', async () => {
        const api = fakeApi();
        api.patch.mockRejectedValue(
            refusal(400, {
                fields: { locale: ['no such language'] },
                message: 'Invalid request',
                type: 'InvalidRequest',
            }),
        );
        renderInspector(api.value, workspace);
        await pick(ENGLISH);
        await button('Save').click();
        await expect.element(page.getByText('no such language')).toBeVisible();
        await expect
            .element(language())
            .toHaveAttribute('aria-invalid', 'true');
    });

    it('shows it, read-only, for a managed workspace', async () => {
        renderInspector(fakeApi().value, { ...workspace, managed: true });
        await expect.element(page.getByText('Default language')).toBeVisible();
        await expect.element(page.getByText(FRENCH)).toBeVisible();
        await expect.element(language()).not.toBeInTheDocument();
    });

    it('keeps it when a workspace is restored', async () => {
        const given = renderInspector(fakeApi().value, {
            ...workspace,
            deleted_at: '2026-12-20T10:00:00Z',
        });
        await button('Restore workspace').click();
        await button('Restore').click();
        await vi.waitFor(() =>
            expect(given.onSaved).toHaveBeenCalledExactlyOnceWith(workspace),
        );
    });
});

describe('Workspaces page', () => {
    it('finds the language of a workspace opened by its link', async () => {
        const api = fakeApi();
        render(api.value, <Workspaces />, `/?id=${workspace.id}`);
        await expect.element(language()).toHaveTextContent('🇫🇷 Français');
        expect(api.read).toHaveBeenCalled();
    });

    it('shows the workspace when its language is not found', async () => {
        const api = fakeApi();
        api.list.mockImplementation((_range, name) =>
            name
                ? Promise.reject(new Error('network'))
                : Promise.resolve({
                      data: { list: [] },
                      headers: {},
                      status: 200,
                  }),
        );
        render(api.value, <Workspaces />, `/?id=${workspace.id}`);
        await expect
            .element(language())
            .toHaveTextContent('Select a language...');
    });
});
