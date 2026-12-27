import { createRoot, type Root } from 'react-dom/client';

import { IntegrationAddDialog } from '@busypeople/app/pages/workspace/integrations/add-dialog';
import PlatformContext, {
    type IPlatform,
} from '@busypeople/app/platform/context';
import type { IntegrationsPreviewOutput } from '@busypeople/server/client/api';
import APIContext, { type IAPIValue } from '@busypeople/ui/hooks/api/context';
import apiDefault from '@busypeople/ui/hooks/api/default';
import WorkspaceContext, {
    type Workspace,
} from '@busypeople/ui/hooks/workspace/context';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';

const LOGO =
    'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"/>';

const preview = vi.fn();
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

/** The dialog, a manifest with this logo checked. */
async function check(
    logos: Partial<Pick<IntegrationsPreviewOutput, 'logo' | 'logo_url'>>,
) {
    preview.mockResolvedValue({
        data: {
            categories: [],
            data_location: [],
            events: [],
            license: null,
            ...logos,
            manifest_digest: 'd1',
            name: 'Memo',
            pricing: null,
            publisher: null,
            scopes: [],
            screenshots: [],
            setup_url: 'https://memo.example.com/setup',
            support: null,
        } satisfies Partial<IntegrationsPreviewOutput>,
    });
    root.render(
        <PlatformContext.Provider
            value={{ openExternal: vi.fn() } as unknown as IPlatform}
        >
            <APIContext.Provider
                value={
                    {
                        ...apiDefault,
                        integrations: {
                            integrationsPreviewPost: preview,
                            integrationsScopesGet: () =>
                                Promise.resolve({ data: { list: [] } }),
                        },
                        ready: true,
                    } as unknown as IAPIValue
                }
            >
                <WorkspaceContext.Provider
                    value={{
                        ready: true,
                        workspace: { id: 'w1' } as Workspace,
                    }}
                >
                    <IntegrationAddDialog open onOpenChange={vi.fn()} />
                </WorkspaceContext.Provider>
            </APIContext.Provider>
        </PlatformContext.Provider>,
    );
    await page
        .getByRole('textbox', { name: 'Manifest URL' })
        .fill('https://memo.example.com/manifest.json');
    await page.getByRole('button', { name: 'Check' }).click();
    return page.getByRole('img', { exact: true, name: 'Memo' });
}

const shown = (logo: Awaited<ReturnType<typeof check>>) =>
    logo.element().querySelector('img');

describe('IntegrationAddDialog', () => {
    it("shows the logo the API gives, not the manifest's URL", async () => {
        const logo = await check({
            logo: LOGO,
            logo_url: 'https://memo.example.com/logo.png',
        });
        await expect.poll(() => shown(logo)?.src).toBe(LOGO);
    });

    it("loads the manifest's URL with an older server, told nothing of the page", async () => {
        const logo = await check({ logo_url: LOGO });
        await expect.poll(() => shown(logo)?.src).toBe(LOGO);
        expect(shown(logo)?.referrerPolicy).toBe('no-referrer');
    });

    it.each([
        ['none usable, says the API', { logo: null, logo_url: LOGO }],
        ['none, with an older server', {}],
        ['a broken one', { logo: 'data:image/png;base64,broken' }],
    ])('shows the initials: %s', async (_, logos) => {
        const logo = await check(logos);
        await expect.element(logo).toHaveTextContent('M');
        // Time for a picture to load, if one were asked for.
        await new Promise((resolve) => setTimeout(resolve, 100));
        expect(shown(logo)).toBeNull();
    });
});
