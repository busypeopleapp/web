import { useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router';

import { UserInspector } from '@busypeople/app/pages/admin/users/inspector';
import type { IUserInvitation } from '@busypeople/app/pages/admin/users/invitation';
import APIContext, { type IAPIValue } from '@busypeople/ui/hooks/api/context';
import apiDefault from '@busypeople/ui/hooks/api/default';

import { afterEach, describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';

const ACME = '01a265b9-4b57-75c1-abf9-0c0cb6cca739';
const BETA = '01a265b9-4b57-75c1-abf9-0c0cb6cca740';
const LINK = 'https://acme.example.com/activate?token=abc';
const EMAIL = 'ada@example.com';

/** A user as the server returns them: inactive until they choose a password. */
const user = {
    active: false,
    email: EMAIL,
    id: 'u1',
    instance_admin: true,
    kind: 'person',
    locale: 'en_US',
    mfa_enabled: false,
    names: {
        '': { first_name: 'Ada', last_name: 'Lovelace' },
        [BETA]: { nickname: 'Countess' },
    },
    password: false,
    workspaces: { [ACME]: 'acme-slug', [BETA]: 'beta-slug' },
};

/** The API the panel calls, with a server that answers `link` or emails. */
function fakeApi(link?: string) {
    const calls = {
        create: vi.fn((_input: unknown) =>
            Promise.resolve({ data: { ...user, activation_link: link } }),
        ),
        invite: vi.fn((_workspace: string, _user: string) =>
            Promise.resolve({ data: { activation_link: link } }),
        ),
        join: vi.fn(),
        names: vi.fn(() => Promise.resolve({ data: {} })),
        namesIn: vi.fn(() => Promise.resolve({ data: {} })),
        patch: vi.fn(),
    };
    const value = {
        ...apiDefault,
        users: {
            usersPost: calls.create,
            usersUserIdGet: () => Promise.resolve({ data: user }),
            usersUserIdNamesPatch: calls.names,
            usersUserIdNamesWorkspacePatch: calls.namesIn,
            usersUserIdPatch: calls.patch,
            usersUserIdWorkspacesGet: () =>
                Promise.resolve({
                    data: {
                        memberships: [
                            { id: ACME, is_admin: false, slug: 'acme-slug' },
                            { id: BETA, is_admin: false, slug: 'beta-slug' },
                        ],
                    },
                }),
        },
        workspaces: {
            workspacesAdminIdMembersUserIdInvitationPost: calls.invite,
            workspacesAdminIdMembersUserIdPut: calls.join,
            workspacesGet: () =>
                Promise.resolve({
                    data: {
                        list: [
                            { id: ACME, name: 'Acme', slug: 'acme-slug' },
                            { id: BETA, name: 'Beta', slug: 'beta-slug' },
                        ],
                    },
                    status: 200,
                }),
        },
    } as unknown as IAPIValue;
    return { ...calls, value };
}

/** The panel as the page shows it: the new user open once created. */
function Panel({ id }: { id: null | string }) {
    const [created, setCreated] = useState<null | {
        id: string;
        invitation: IUserInvitation;
    }>(null);
    const shown = created?.id ?? id;
    return (
        <UserInspector
            id={shown}
            invitation={created?.invitation}
            key={shown}
            onCreated={(newId, invitation) =>
                setCreated({ id: newId, invitation })
            }
            onSaved={() => undefined}
        />
    );
}

let root: null | Root = null;
let host: HTMLElement | null = null;

function render(api: IAPIValue, id: null | string) {
    host = document.createElement('div');
    document.body.append(host);
    root = createRoot(host);
    root.render(
        <MemoryRouter>
            <APIContext.Provider value={api}>
                <Panel id={id} />
            </APIContext.Provider>
        </MemoryRouter>,
    );
}

/** Fills the form: Ada, an administrator, in Beta then Acme. */
async function fill() {
    await page.getByRole('textbox', { name: 'Email' }).fill(EMAIL);
    await page.getByRole('checkbox', { name: /Instance admin/ }).click();
    await page.getByRole('textbox', { name: 'First name' }).fill('Ada');
    await page.getByRole('textbox', { name: 'Last name' }).fill('Lovelace');
    await page.getByRole('checkbox', { name: 'Beta' }).click();
    await page.getByRole('checkbox', { name: 'Acme' }).click();
}

const create = () => page.getByRole('button', { name: 'Create' }).click();

afterEach(() => {
    root?.unmount();
    host?.remove();
    root = null;
    host = null;
});

describe('UserInspector', () => {
    it('needs names and a workspace, for an administrator too', async () => {
        const api = fakeApi();
        render(api.value, null);
        await page.getByRole('textbox', { name: 'Email' }).fill(EMAIL);
        await page.getByRole('checkbox', { name: /Instance admin/ }).click();
        await create();
        await vi.waitFor(() =>
            expect(
                document.querySelectorAll('[data-slot="field-error"]'),
            ).toHaveLength(3),
        );
        expect(api.create).not.toHaveBeenCalled();
    });

    it('creates in one request, then gives the link to pass on', async () => {
        const api = fakeApi(LINK);
        render(api.value, null);
        await fill();
        await create();
        await expect
            .element(page.getByRole('textbox', { name: 'Invitation link' }))
            .toHaveValue(LINK);
        expect(api.create).toHaveBeenCalledExactlyOnceWith({
            email: EMAIL,
            first_name: 'Ada',
            instance_admin: true,
            last_name: 'Lovelace',
            workspaces: [BETA, ACME],
        });
        expect(api.patch).not.toHaveBeenCalled();
        expect(api.join).not.toHaveBeenCalled();
    });

    it('says the invitation was sent when the instance emails', async () => {
        const api = fakeApi();
        render(api.value, null);
        await fill();
        await create();
        await expect
            .element(page.getByText(/Their invitation is for "Beta"/))
            .toBeVisible();
        await expect
            .element(page.getByRole('status'))
            .toHaveTextContent(`Invitation sent to ${EMAIL}.`);
        expect(document.body.textContent).not.toContain('Invitation link');
    });

    it('invites again someone who has no password yet', async () => {
        const api = fakeApi(LINK);
        render(api.value, 'u1');
        await page.getByRole('button', { name: 'Resend invitation' }).click();
        await expect
            .element(page.getByRole('textbox', { name: 'Invitation link' }))
            .toHaveValue(LINK);
        expect(api.invite).toHaveBeenCalledExactlyOnceWith(ACME, 'u1');
    });

    it('changes the names in the instance, then in a workspace', async () => {
        const api = fakeApi();
        render(api.value, 'u1');
        await expect
            .element(page.getByText('Names — In workspace "Beta"'))
            .toBeVisible();
        // The instance, Acme, then Beta.
        await page
            .getByRole('textbox', { name: 'First name' })
            .nth(0)
            .fill('Augusta');
        await page.getByRole('textbox', { name: 'Nickname' }).nth(2).fill('');
        await page.getByRole('button', { exact: true, name: 'Save' }).click();
        await vi.waitFor(() =>
            expect(api.namesIn).toHaveBeenCalledExactlyOnceWith('u1', BETA, {
                nickname: '',
            }),
        );
        expect(api.names).toHaveBeenCalledExactlyOnceWith('u1', {
            first_name: 'Augusta',
        });
        expect(api.patch).not.toHaveBeenCalled();
    });

    it('says why the server refuses to lock oneself out', async () => {
        const reason = 'You cannot disable your own account';
        const api = fakeApi();
        api.patch.mockRejectedValue(
            Object.assign(new Error('409'), {
                response: {
                    data: { message: reason, type: 'SelfDeactivation' },
                    status: 409,
                },
            }),
        );
        render(api.value, 'u1');
        await page.getByRole('switch', { name: 'Active' }).click();
        await page.getByRole('button', { exact: true, name: 'Save' }).click();
        await expect.element(page.getByText(reason)).toBeVisible();
    });
});
