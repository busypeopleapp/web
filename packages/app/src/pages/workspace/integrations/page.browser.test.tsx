import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter, Route, Routes } from 'react-router';

import IntegrationPage from '@busypeople/app/pages/workspace/integrations/page';
import PlatformContext, {
    type IPlatform,
} from '@busypeople/app/platform/context';
import type { IntegrationsIntegrationOutput } from '@busypeople/server/client/api';
import APIContext, { type IAPIValue } from '@busypeople/ui/hooks/api/context';
import apiDefault from '@busypeople/ui/hooks/api/default';
import AuthContext, {
    type IAuthValue,
} from '@busypeople/ui/hooks/auth/context';
import authDefault from '@busypeople/ui/hooks/auth/default';
import WorkspaceContext, {
    type Workspace,
} from '@busypeople/ui/hooks/workspace/context';

import { toast, Toaster } from 'sonner';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';

const redirect = (code: string) =>
    `https://memo.example.com/settings?code=${code}`;

const read = vi.fn();
const askSettings = vi.fn();
const openExternal = vi.fn();
const open = vi.spyOn(window, 'open');
let root: Root;
let container: HTMLElement;

beforeEach(() => {
    container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
});
afterEach(() => {
    toast.dismiss();
    root.unmount();
    container.remove();
    vi.resetAllMocks();
});

/** A new tab, as the page uses it. */
function newTab() {
    const tab = {
        close: vi.fn(),
        location: { replace: vi.fn() },
        opener: window as null | Window,
    };
    open.mockReturnValue(tab as unknown as Window);
    return tab;
}

/** An error the API answers. */
const refusal = (status: number, type: string, message: string) =>
    Object.assign(new Error(String(status)), {
        response: { data: { message, type }, status },
    });

const integration = (canOpenSettings: boolean) => ({
    data: {
        added_at: '2027-01-11T09:00:00Z',
        bot: 'u2',
        can_open_settings: canOpenSettings,
        categories: [],
        data_location: [],
        description: '',
        events: [],
        handle: 'memo',
        id: 'i1',
        manifest_url: 'https://example.com/manifest.json',
        name: 'Memo',
        scopes: [],
        screenshots: [],
        state: 'active',
    } as unknown as IntegrationsIntegrationOutput,
});

/** The page of an integration, for a workspace admin. */
async function show(canOpenSettings = true, kind: IPlatform['kind'] = 'web') {
    read.mockResolvedValue(integration(canOpenSettings));
    const api = {
        ...apiDefault,
        integrations: {
            integrationsIdGet: read,
            integrationsIdSettingsPost: askSettings,
            integrationsScopesGet: () =>
                Promise.resolve({ data: { list: [] } }),
        },
        ready: true,
        users: {
            usersUserIdWorkspacesGet: () =>
                Promise.resolve({
                    data: { memberships: [{ id: 'w1', is_admin: true }] },
                }),
        },
    } as unknown as IAPIValue;
    const auth = { ...authDefault, user: { id: 'u1' } } as IAuthValue;
    const workspace = { ready: true, workspace: { id: 'w1' } as Workspace };
    root.render(
        <MemoryRouter initialEntries={['/workspace/integrations/i1']}>
            <PlatformContext.Provider
                value={{ kind, openExternal } as unknown as IPlatform}
            >
                <APIContext.Provider value={api}>
                    <AuthContext.Provider value={auth}>
                        <WorkspaceContext.Provider value={workspace}>
                            <Routes>
                                <Route
                                    element={<IntegrationPage />}
                                    path="/workspace/integrations/:integrationId"
                                />
                            </Routes>
                            <Toaster />
                        </WorkspaceContext.Provider>
                    </AuthContext.Provider>
                </APIContext.Provider>
            </PlatformContext.Provider>
        </MemoryRouter>,
    );
    await expect
        .element(page.getByRole('heading', { name: 'Manage' }))
        .toBeVisible();
    return page.getByRole('button', { exact: true, name: 'Settings' });
}

describe('The settings of an integration, from its page', () => {
    it('are the first thing to manage, when they can be opened', async () => {
        const button = await show();
        await expect.element(button).toBeEnabled();
        const section = button.element().closest('section');
        expect(section?.querySelector('button')).toBe(button.element());
    });

    it("aren't offered when they can't be opened", async () => {
        const button = await show(false);
        expect(button.query()).toBeNull();
    });

    it('open in a tab made in the click, sent there once known', async () => {
        const tab = newTab();
        let answer: (value: unknown) => void = () => undefined;
        askSettings.mockReturnValue(
            new Promise((resolve) => (answer = resolve)),
        );
        const button = await show();
        await button.click();

        // Without `noopener`, which gives no tab to send anywhere.
        expect(open).toHaveBeenCalledExactlyOnceWith('', '_blank');
        expect(open.mock.invocationCallOrder[0]).toBeLessThan(
            askSettings.mock.invocationCallOrder[0],
        );
        expect(askSettings).toHaveBeenCalledExactlyOnceWith('w1', 'i1');
        expect(tab.location.replace).not.toHaveBeenCalled();
        await expect.element(button).toBeDisabled();

        // Cut from this page before it goes there.
        tab.location.replace.mockImplementation(() =>
            expect(tab.opener).toBeNull(),
        );
        answer({ data: { settings_redirect: redirect('one') } });
        await expect.element(button).toBeEnabled();
        expect(tab.location.replace).toHaveBeenCalledExactlyOnceWith(
            redirect('one'),
        );
        expect(tab.close).not.toHaveBeenCalled();
        expect(openExternal).not.toHaveBeenCalled();
        expect(document.body.innerHTML).not.toContain('memo.example.com');
    });

    it('are asked for again on each click', async () => {
        const tab = newTab();
        askSettings
            .mockResolvedValueOnce({
                data: { settings_redirect: redirect('one') },
            })
            .mockResolvedValueOnce({
                data: { settings_redirect: redirect('two') },
            });
        const button = await show();
        await button.click();
        await expect.element(button).toBeEnabled();
        await button.click();
        await expect
            .poll(() => tab.location.replace.mock.calls)
            .toEqual([[redirect('one')], [redirect('two')]]);
        expect(askSettings).toHaveBeenCalledTimes(2);
    });

    it.each([
        [409, 'Conflict', 'It has no settings page.'],
        [403, 'IntegrationsOff', 'Integrations are off.'],
    ])(
        'close the tab, say why and follow its state: %i %s',
        async (status, type, message) => {
            const tab = newTab();
            askSettings.mockRejectedValue(refusal(status, type, message));
            const button = await show();
            read.mockResolvedValue(integration(false));
            await button.click();
            await expect.element(page.getByText(message)).toBeVisible();
            expect(tab.close).toHaveBeenCalledOnce();
            expect(tab.location.replace).not.toHaveBeenCalled();
            await expect.poll(() => button.query()).toBeNull();
        },
    );

    it('can be asked for again after another failure', async () => {
        const tab = newTab();
        askSettings.mockRejectedValue(new Error('Network Error'));
        const button = await show();
        const reads = read.mock.calls.length;
        await button.click();
        await expect
            .element(page.getByText('The settings couldn’t be opened.'))
            .toBeVisible();
        expect(tab.close).toHaveBeenCalledOnce();
        await expect.element(button).toBeEnabled();
        expect(read).toHaveBeenCalledTimes(reads);
    });

    it('say so when the tab is blocked, and ask for nothing', async () => {
        open.mockReturnValue(null);
        const button = await show();
        await button.click();
        await expect
            .element(page.getByText(/^The new tab was blocked/))
            .toBeVisible();
        expect(askSettings).not.toHaveBeenCalled();
        await expect.element(button).toBeEnabled();
    });

    it("open in the user's browser from the desktop app", async () => {
        askSettings.mockResolvedValue({
            data: { settings_redirect: redirect('one') },
        });
        const button = await show(true, 'desktop');
        await button.click();
        await expect
            .poll(() => openExternal.mock.calls)
            .toEqual([[redirect('one')]]);
        expect(open).not.toHaveBeenCalled();
    });
});
