import type {
    WorkspacesApi,
    WorkspacesConnectionOutput,
} from '@busypeople/server/client/api';
import { IdentityProviders } from '@busypeople/ui/components/identity-providers';
import APIContext from '@busypeople/ui/hooks/api/context';
import apiDefault from '@busypeople/ui/hooks/api/default';
import WorkspaceContext, {
    type Workspace,
} from '@busypeople/ui/hooks/workspace/context';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';

const workspaces = {
    workspacesConnectionsConnectionIdDelete: fn(),
    workspacesConnectionsConnectionIdPatch: fn(),
    workspacesConnectionsConnectionIdTestPost: fn(),
    workspacesConnectionsGet: fn(),
    workspacesConnectionsPost: fn(),
};

function connection(
    id: string,
    name: string,
    changes: Partial<WorkspacesConnectionOutput> = {},
): WorkspacesConnectionOutput {
    return {
        available: true,
        callback_url: `https://api.example.com/auth/sso/${id}/callback`,
        created: '2026-12-01T10:00:00Z',
        enabled: false,
        id,
        kind: 'oidc',
        ldap: null,
        name,
        oidc: {
            client_id: `${id}-client`,
            email_claim: 'email',
            has_client_secret: true,
            issuer: 'https://login.microsoftonline.com/tenant/v2.0',
        },
        saml: null,
        unavailable_reason: null,
        updated: '2026-12-01T10:00:00Z',
        ...changes,
    };
}

const entra = connection('c1', 'Acme Entra', { enabled: true });
const okta = connection('c2', 'Acme Okta', {
    oidc: {
        client_id: 'okta-client',
        email_claim: 'email',
        has_client_secret: true,
        issuer: 'https://acme.okta.com',
    },
});
const outOfPlan = connection('c3', 'Acme Keycloak', {
    available: false,
    enabled: true,
    unavailable_reason: 'plan',
});

const adfs = connection('c4', 'Acme ADFS', {
    callback_url: 'https://api.example.com/auth/sso/c4/acs',
    kind: 'saml',
    oidc: null,
    saml: {
        email_attribute: null,
        entity_id: 'https://api.example.com/auth/sso/c4',
        has_metadata_xml: true,
        metadata_url: null,
        sp_metadata_url: 'https://api.example.com/auth/sso/c4/metadata',
    },
});

const directory = connection('c5', 'Acme AD', {
    callback_url: '',
    kind: 'ldap',
    ldap: {
        base_dn: 'OU=Staff,DC=acme,DC=com',
        bind_dn: 'CN=busypeople,OU=Services,DC=acme,DC=com',
        email_attribute: 'mail',
        has_bind_password: true,
        has_ca_cert: false,
        start_tls: false,
        url: 'ldaps://dc1.acme.com',
        user_filter: '(mail={email})',
    },
    oidc: null,
});

/** A refusal as the API client throws it. */
function refusal(
    type: string,
    status: number,
    extra: { fields?: Record<string, string[]> } = {},
) {
    return Object.assign(new Error(type), {
        response: { data: { message: type, type, ...extra }, status },
    });
}

const answer = (data: unknown) => Promise.resolve({ data, status: 200 });

const meta: Meta<typeof IdentityProviders> = {
    beforeEach: () => {
        for (const mock of Object.values(workspaces)) mock.mockReset();
        workspaces.workspacesConnectionsGet.mockImplementation(() =>
            answer({ list: [entra, okta] }),
        );
        workspaces.workspacesConnectionsPost.mockImplementation(() =>
            answer(connection('c9', 'New')),
        );
        workspaces.workspacesConnectionsConnectionIdPatch.mockImplementation(
            () => answer(entra),
        );
        workspaces.workspacesConnectionsConnectionIdDelete.mockImplementation(
            () => answer(null),
        );
    },
    component: IdentityProviders,
    decorators: [
        (Story) => (
            <APIContext.Provider
                value={{
                    ...apiDefault,
                    ready: true,
                    workspaces: workspaces as unknown as WorkspacesApi,
                }}
            >
                <WorkspaceContext.Provider
                    value={{
                        ready: true,
                        workspace: { id: 'w1', name: 'Acme' } as Workspace,
                    }}
                >
                    <div style={{ maxWidth: 720 }}>
                        <Story />
                    </div>
                </WorkspaceContext.Provider>
            </APIContext.Provider>
        ),
    ],
    title: 'UI/IdentityProviders',
};

export default meta;
type Story = StoryObj<typeof IdentityProviders>;

const item = async (
    canvas: ReturnType<typeof within>,
    name: string,
): Promise<ReturnType<typeof within>> =>
    within(await canvas.findByRole('listitem', { name }));

/**
 * Each identity provider: its status, its switch, the redirect URL to
 * copy and its configuration, its secret never shown.
 */
export const Default: Story = {
    play: async ({ canvas }) => {
        const on = await item(canvas, 'Acme Entra');
        await expect(on.getByText('On')).toBeVisible();
        await expect(on.getByRole('switch')).toBeChecked();
        await expect(on.getByLabelText('Redirect URL')).toHaveValue(
            'https://api.example.com/auth/sso/c1/callback',
        );
        await expect(on.getByRole('button', { name: /copy/i })).toBeVisible();
        await expect(on.getByText('c1-client')).toBeVisible();
        await expect(on.getByText('Set')).toBeVisible();

        const off = await item(canvas, 'Acme Okta');
        await expect(off.getByText('Off')).toBeVisible();
        await expect(off.getByRole('switch')).not.toBeChecked();
    },
};

/** Not in the plan: why, and its switch disabled. */
export const NotInPlan: Story = {
    beforeEach: () => {
        workspaces.workspacesConnectionsGet.mockImplementation(() =>
            answer({ list: [outOfPlan] }),
        );
    },
    play: async ({ canvas }) => {
        const it = await item(canvas, 'Acme Keycloak');
        await expect(it.getByText('Not in your plan')).toBeVisible();
        await expect(
            it.getByText(/Your plan doesn’t include single sign-on/),
        ).toBeVisible();
        await expect(it.getByRole('switch')).toBeDisabled();
    },
};

/** Turned off on the instance: why, and its switch disabled. */
export const OffOnInstance: Story = {
    beforeEach: () => {
        workspaces.workspacesConnectionsGet.mockImplementation(() =>
            answer({
                list: [{ ...outOfPlan, unavailable_reason: 'instance' }],
            }),
        );
    },
    play: async ({ canvas }) => {
        const it = await item(canvas, 'Acme Keycloak');
        await expect(it.getByText('Turned off on this instance')).toBeVisible();
        await expect(it.getByRole('switch')).toBeDisabled();
    },
};

/** Nothing yet: the button to add one. */
export const Empty: Story = {
    beforeEach: () => {
        workspaces.workspacesConnectionsGet.mockImplementation(() =>
            answer({ list: [] }),
        );
    },
    play: async ({ canvas }) => {
        await expect(
            await canvas.findByText('No identity provider yet.'),
        ).toBeVisible();
        await expect(
            canvas.getByRole('button', { name: 'Add an identity provider' }),
        ).toBeEnabled();
    },
};

/** Ten already: no more. */
export const Full: Story = {
    beforeEach: () => {
        workspaces.workspacesConnectionsGet.mockImplementation(() =>
            answer({
                list: Array.from({ length: 10 }, (_, i) =>
                    connection(`c${i}`, `Provider ${i}`),
                ),
            }),
        );
    },
    play: async ({ canvas }) => {
        await expect(
            await canvas.findByRole('button', {
                name: 'Add an identity provider',
            }),
        ).toBeDisabled();
        await expect(
            canvas.getByText('A workspace has at most 10 identity providers.'),
        ).toBeVisible();
    },
};

const openForm = async (canvas: ReturnType<typeof within>) => {
    await userEvent.click(
        await canvas.findByRole('button', { name: 'Add an identity provider' }),
    );
    await userEvent.type(await canvas.findByLabelText(/^Name/), 'Acme SSO');
    await userEvent.type(
        canvas.getByLabelText(/^Issuer URL/),
        'https://accounts.google.com',
    );
    await userEvent.type(canvas.getByLabelText(/^Client ID/), 'client-1');
};

/** Added turned off, the email claim left to the server's default. */
export const Adds: Story = {
    play: async ({ canvas }) => {
        await openForm(canvas);
        await expect(
            canvas.getByRole('button', {
                name: 'Setup help for common providers',
            }),
        ).toBeVisible();
        await userEvent.type(canvas.getByLabelText(/^Client secret/), 's3cret');
        await userEvent.click(canvas.getByRole('button', { name: 'Add' }));
        await waitFor(() =>
            expect(workspaces.workspacesConnectionsPost).toHaveBeenCalledWith(
                'w1',
                {
                    enabled: false,
                    kind: 'oidc',
                    name: 'Acme SSO',
                    oidc: {
                        client_id: 'client-1',
                        client_secret: 's3cret',
                        email_claim: undefined,
                        issuer: 'https://accounts.google.com',
                    },
                },
            ),
        );
        await waitFor(() =>
            expect(workspaces.workspacesConnectionsGet).toHaveBeenCalledTimes(
                2,
            ),
        );
    },
};

/** The client secret is required to add one. */
export const NeedsASecret: Story = {
    play: async ({ canvas }) => {
        await openForm(canvas);
        await userEvent.click(canvas.getByRole('button', { name: 'Add' }));
        await waitFor(() =>
            expect(canvas.getByLabelText(/^Client secret/)).toHaveAttribute(
                'aria-invalid',
                'true',
            ),
        );
        await expect(
            workspaces.workspacesConnectionsPost,
        ).not.toHaveBeenCalled();
    },
};

/** The issuer's discovery document unread (422): said on the field. */
export const IssuerRefused: Story = {
    play: async ({ canvas }) => {
        workspaces.workspacesConnectionsPost.mockRejectedValueOnce(
            refusal('InvalidRequest', 422, {
                fields: {
                    'oidc.issuer': ['the discovery document cannot be read'],
                },
            }),
        );
        await openForm(canvas);
        await userEvent.type(canvas.getByLabelText(/^Client secret/), 's3cret');
        await userEvent.click(canvas.getByRole('button', { name: 'Add' }));
        await waitFor(() =>
            expect(canvas.getByLabelText(/^Issuer URL/)).toHaveAttribute(
                'aria-invalid',
                'true',
            ),
        );
        await expect(
            canvas.getAllByText(/the discovery document cannot be read/)[0],
        ).toBeVisible();
    },
};

/** The plan lacks single sign-on (403 PlanLimit): upgrading suggested. */
export const PlanLimit: Story = {
    play: async ({ canvas }) => {
        workspaces.workspacesConnectionsPost.mockRejectedValueOnce(
            refusal('PlanLimit', 403),
        );
        await openForm(canvas);
        await userEvent.type(canvas.getByLabelText(/^Client secret/), 's3cret');
        await userEvent.click(canvas.getByRole('button', { name: 'Add' }));
        await expect(
            await canvas.findByText(
                /Your plan doesn’t include single sign-on\. Ask your instance administrators to upgrade it\./,
            ),
        ).toBeVisible();
    },
};

/** Changed: an empty client secret keeps the current one. */
export const EditsKeepingTheSecret: Story = {
    play: async ({ canvas }) => {
        const it = await item(canvas, 'Acme Okta');
        await userEvent.click(it.getByRole('button', { name: 'Edit' }));
        await expect(
            await it.findByText('Set. Leave empty to keep it.'),
        ).toBeVisible();
        const name = it.getByLabelText(/^Name/);
        await userEvent.clear(name);
        await userEvent.type(name, 'Okta');
        await userEvent.click(it.getByRole('button', { name: 'Save' }));
        await waitFor(() =>
            expect(
                workspaces.workspacesConnectionsConnectionIdPatch,
            ).toHaveBeenCalledWith('w1', 'c2', {
                name: 'Okta',
                oidc: {
                    client_id: 'okta-client',
                    client_secret: '',
                    email_claim: 'email',
                    issuer: 'https://acme.okta.com',
                },
            }),
        );
    },
};

/** Turned on at once. */
export const TurnsOn: Story = {
    play: async ({ canvas }) => {
        const it = await item(canvas, 'Acme Okta');
        await userEvent.click(it.getByRole('switch'));
        await waitFor(() =>
            expect(
                workspaces.workspacesConnectionsConnectionIdPatch,
            ).toHaveBeenCalledWith('w1', 'c2', { enabled: true }),
        );
    },
};

/** Turned on while the instance turned single sign-on off (403). */
export const TurnOnForbidden: Story = {
    play: async ({ canvas }) => {
        workspaces.workspacesConnectionsConnectionIdPatch.mockRejectedValueOnce(
            refusal('Forbidden', 403),
        );
        const it = await item(canvas, 'Acme Okta');
        await userEvent.click(it.getByRole('switch'));
        await expect(
            await it.findByText(
                /Single sign-on is turned off on this instance/,
            ),
        ).toBeVisible();
    },
};

/** Turned off once confirmed: its members are signed out. */
export const TurnsOff: Story = {
    play: async ({ canvas, canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        const it = await item(canvas, 'Acme Entra');
        await userEvent.click(it.getByRole('switch'));
        const dialog = within(
            await body.findByRole('alertdialog', {
                name: 'Turn off Acme Entra?',
            }),
        );
        await userEvent.click(dialog.getByRole('button', { name: 'Turn off' }));
        await waitFor(() =>
            expect(
                workspaces.workspacesConnectionsConnectionIdPatch,
            ).toHaveBeenCalledWith('w1', 'c1', { enabled: false }),
        );
    },
};

/** Removed once confirmed: its linked accounts and sessions with it. */
export const Removes: Story = {
    play: async ({ canvas, canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        const it = await item(canvas, 'Acme Okta');
        await userEvent.click(it.getByRole('button', { name: 'Remove' }));
        const message = await body.findByText(
            /The accounts linked at Acme Okta are unlinked/,
        );
        await waitFor(() => expect(message).toBeVisible());
        await userEvent.click(body.getByRole('button', { name: 'Confirm' }));
        await waitFor(() =>
            expect(
                workspaces.workspacesConnectionsConnectionIdDelete,
            ).toHaveBeenCalledWith('w1', 'c2'),
        );
        await waitFor(() =>
            expect(workspaces.workspacesConnectionsGet).toHaveBeenCalledTimes(
                2,
            ),
        );
    },
};

/** A read-only workspace: the list only. */
export const ReadOnly: Story = {
    args: { readOnly: true },
    play: async ({ canvas }) => {
        const it = await item(canvas, 'Acme Entra');
        await expect(it.getByRole('switch')).toBeDisabled();
        await expect(it.queryByRole('button', { name: 'Edit' })).toBeNull();
        await expect(
            canvas.queryByRole('button', { name: 'Add an identity provider' }),
        ).toBeNull();
    },
};

/**
 * A SAML identity provider: what to register at it (entity ID, ACS URL,
 * metadata URL), the NameID it must send, its pasted metadata.
 */
export const Saml: Story = {
    beforeEach: () => {
        workspaces.workspacesConnectionsGet.mockImplementation(() =>
            answer({ list: [adfs] }),
        );
    },
    play: async ({ canvas }) => {
        const it = await item(canvas, 'Acme ADFS');
        const register = within(
            it.getByRole('region', {
                name: 'What to register at your identity provider',
            }),
        );
        await expect(register.getByLabelText('Entity ID')).toHaveValue(
            'https://api.example.com/auth/sso/c4',
        );
        await expect(register.getByLabelText('ACS / Reply URL')).toHaveValue(
            'https://api.example.com/auth/sso/c4/acs',
        );
        await expect(register.getByLabelText('Metadata URL')).toHaveValue(
            'https://api.example.com/auth/sso/c4/metadata',
        );
        await expect(
            register.getByRole('link', { name: 'Download the metadata (XML)' }),
        ).toHaveAttribute(
            'href',
            'https://api.example.com/auth/sso/c4/metadata',
        );
        await expect(
            register.getByText(/persistent or email NameID/),
        ).toBeVisible();
        await expect(it.queryByLabelText('Redirect URL')).toBeNull();
        await expect(it.getByText('Pasted XML')).toBeVisible();
        await expect(it.getByText('Automatic')).toBeVisible();
    },
};

/** SAML turned off on the instance: said for SAML. */
export const SamlOffOnInstance: Story = {
    beforeEach: () => {
        workspaces.workspacesConnectionsGet.mockImplementation(() =>
            answer({
                list: [
                    {
                        ...adfs,
                        available: false,
                        unavailable_reason: 'instance',
                    },
                ],
            }),
        );
    },
    play: async ({ canvas }) => {
        const it = await item(canvas, 'Acme ADFS');
        await expect(
            it.getByText(/SAML sign-in is turned off on this instance/),
        ).toBeVisible();
        await expect(it.getByRole('switch')).toBeDisabled();
    },
};

const openSamlForm = async (canvas: ReturnType<typeof within>) => {
    await userEvent.click(
        await canvas.findByRole('button', { name: 'Add an identity provider' }),
    );
    await userEvent.click(await canvas.findByRole('radio', { name: 'SAML' }));
    await userEvent.type(canvas.getByLabelText(/^Name/), 'Acme ADFS');
};

/** A SAML one, from its metadata URL, the email attribute left default. */
export const AddsSaml: Story = {
    play: async ({ canvas }) => {
        await openSamlForm(canvas);
        await userEvent.click(
            canvas.getByRole('button', {
                name: 'Setup help for common providers',
            }),
        );
        await expect(await canvas.findByText('ADFS')).toBeVisible();
        await userEvent.type(
            canvas.getByLabelText(/^Metadata URL/),
            'https://adfs.acme.com/FederationMetadata/2007-06/FederationMetadata.xml',
        );
        await userEvent.click(canvas.getByRole('button', { name: 'Add' }));
        await waitFor(() =>
            expect(workspaces.workspacesConnectionsPost).toHaveBeenCalledWith(
                'w1',
                {
                    enabled: false,
                    kind: 'saml',
                    name: 'Acme ADFS',
                    saml: {
                        email_attribute: undefined,
                        metadata_url:
                            'https://adfs.acme.com/FederationMetadata/2007-06/FederationMetadata.xml',
                    },
                },
            ),
        );
    },
};

/** A SAML one from its metadata file, uploaded. */
export const AddsSamlFromAFile: Story = {
    play: async ({ canvas }) => {
        await openSamlForm(canvas);
        await userEvent.click(
            canvas.getByRole('radio', { name: 'Paste or upload the file' }),
        );
        const xml = '<EntityDescriptor entityID="https://idp.acme.com"/>';
        await userEvent.upload(
            canvas.getByLabelText('Metadata file'),
            new File([xml], 'metadata.xml', { type: 'text/xml' }),
        );
        await waitFor(() =>
            expect(canvas.getByLabelText(/^Metadata \(XML\)/)).toHaveValue(xml),
        );
        await userEvent.type(canvas.getByLabelText(/^Email attribute/), 'upn');
        await userEvent.click(canvas.getByRole('button', { name: 'Add' }));
        await waitFor(() =>
            expect(workspaces.workspacesConnectionsPost).toHaveBeenCalledWith(
                'w1',
                {
                    enabled: false,
                    kind: 'saml',
                    name: 'Acme ADFS',
                    saml: { email_attribute: 'upn', metadata_xml: xml },
                },
            ),
        );
    },
};

/** The metadata required, then unreadable (422): said on its field. */
export const SamlMetadataRefused: Story = {
    play: async ({ canvas }) => {
        await openSamlForm(canvas);
        await userEvent.click(canvas.getByRole('button', { name: 'Add' }));
        const url = canvas.getByLabelText(/^Metadata URL/);
        await waitFor(() =>
            expect(url).toHaveAttribute('aria-invalid', 'true'),
        );
        await expect(
            workspaces.workspacesConnectionsPost,
        ).not.toHaveBeenCalled();

        workspaces.workspacesConnectionsPost.mockRejectedValueOnce(
            refusal('InvalidRequest', 422, {
                fields: {
                    'saml.metadata_url': [
                        'the identity provider’s metadata could not be read',
                    ],
                },
            }),
        );
        await userEvent.type(url, 'https://idp.acme.com/metadata');
        await userEvent.click(canvas.getByRole('button', { name: 'Add' }));
        await expect(
            (await canvas.findAllByText(/metadata could not be read/))[0],
        ).toBeVisible();
    },
};

/** Renamed: its pasted metadata is kept, the configuration not sent. */
export const SamlRenamed: Story = {
    beforeEach: () => {
        workspaces.workspacesConnectionsGet.mockImplementation(() =>
            answer({ list: [adfs] }),
        );
    },
    play: async ({ canvas }) => {
        const it = await item(canvas, 'Acme ADFS');
        await userEvent.click(it.getByRole('button', { name: 'Edit' }));
        await expect(it.queryByRole('radio', { name: 'SAML' })).toBeNull();
        const name = await it.findByLabelText(/^Name/);
        await userEvent.clear(name);
        await userEvent.type(name, 'ADFS');
        await userEvent.click(it.getByRole('button', { name: 'Save' }));
        await waitFor(() =>
            expect(
                workspaces.workspacesConnectionsConnectionIdPatch,
            ).toHaveBeenCalledWith('w1', 'c4', {
                name: 'ADFS',
                saml: undefined,
            }),
        );
    },
};

/**
 * Its email attribute changed: the pasted metadata, replaced whole with
 * it, is pasted again.
 */
export const SamlAttributeNeedsTheMetadata: Story = {
    beforeEach: () => {
        workspaces.workspacesConnectionsGet.mockImplementation(() =>
            answer({ list: [adfs] }),
        );
    },
    play: async ({ canvas }) => {
        const it = await item(canvas, 'Acme ADFS');
        await userEvent.click(it.getByRole('button', { name: 'Edit' }));
        await userEvent.type(
            await it.findByLabelText(/^Email attribute/),
            'upn',
        );
        await userEvent.click(it.getByRole('button', { name: 'Save' }));
        await waitFor(() =>
            expect(it.getByLabelText(/^Metadata \(XML\)/)).toHaveAttribute(
                'aria-invalid',
                'true',
            ),
        );
        await expect(
            workspaces.workspacesConnectionsConnectionIdPatch,
        ).not.toHaveBeenCalled();
    },
};

const directoryItem = (canvas: ReturnType<typeof within>) =>
    item(canvas, 'Acme AD');

/** The list holds the LDAP directory only. */
const directoryOnly = () => {
    workspaces.workspacesConnectionsGet.mockImplementation(() =>
        answer({ list: [directory] }),
    );
};

/**
 * An LDAP directory: its settings, the note that the server must reach
 * it, nothing to register at a provider.
 */
export const Ldap: Story = {
    beforeEach: () => {
        workspaces.workspacesConnectionsGet.mockImplementation(() =>
            answer({ list: [directory] }),
        );
    },
    play: async ({ canvas }) => {
        const it = await item(canvas, 'Acme AD');
        await expect(it.getByText('ldaps://dc1.acme.com')).toBeVisible();
        await expect(
            it.getByText(/must be reachable from the BusyPeople server/),
        ).toBeVisible();
        await expect(it.getByText('OU=Staff,DC=acme,DC=com')).toBeVisible();
        await expect(it.getByText('(mail={email})')).toBeVisible();
        await expect(it.queryByLabelText('Redirect URL')).toBeNull();
        await expect(
            it.queryByRole('region', {
                name: 'What to register at your identity provider',
            }),
        ).toBeNull();
    },
};

const openLdapForm = async (canvas: ReturnType<typeof within>) => {
    await userEvent.click(
        await canvas.findByRole('button', { name: 'Add an identity provider' }),
    );
    await userEvent.click(await canvas.findByRole('radio', { name: 'LDAP' }));
    await userEvent.type(canvas.getByLabelText(/^Name/), 'Acme AD');
};

const fillLdap = async (canvas: ReturnType<typeof within>, url: string) => {
    await userEvent.type(canvas.getByLabelText(/^Directory URL/), url);
    await userEvent.type(
        canvas.getByLabelText(/^Service account DN/),
        'CN=svc,DC=acme,DC=com',
    );
    await userEvent.type(
        canvas.getByLabelText(/^Service account password/),
        'pw',
    );
    await userEvent.type(canvas.getByLabelText(/^Base DN/), 'DC=acme,DC=com');
};

/**
 * An LDAP one: StartTLS ticked from an ldap:// URL, the defaults left to
 * the server, no setup hints.
 */
export const AddsLdap: Story = {
    play: async ({ canvas }) => {
        await openLdapForm(canvas);
        await expect(
            canvas.queryByRole('button', {
                name: 'Setup help for common providers',
            }),
        ).toBeNull();
        await fillLdap(canvas, 'ldap://dc1.acme.com');
        await waitFor(() =>
            expect(
                canvas.getByRole('checkbox', { name: /Use StartTLS/ }),
            ).toBeChecked(),
        );
        await userEvent.click(canvas.getByRole('button', { name: 'Add' }));
        await waitFor(() =>
            expect(workspaces.workspacesConnectionsPost).toHaveBeenCalledWith(
                'w1',
                {
                    enabled: false,
                    kind: 'ldap',
                    ldap: {
                        base_dn: 'DC=acme,DC=com',
                        bind_dn: 'CN=svc,DC=acme,DC=com',
                        bind_password: 'pw',
                        ca_cert: undefined,
                        email_attribute: undefined,
                        start_tls: true,
                        url: 'ldap://dc1.acme.com',
                        user_filter: undefined,
                    },
                    name: 'Acme AD',
                },
            ),
        );
    },
};

/** Not an LDAP URL, and a filter without `{email}`: refused here. */
export const LdapChecked: Story = {
    play: async ({ canvas }) => {
        await openLdapForm(canvas);
        await fillLdap(canvas, 'http://dc1.acme.com');
        await userEvent.type(canvas.getByLabelText(/^User filter/), '(uid=x)');
        await userEvent.click(canvas.getByRole('button', { name: 'Add' }));
        await expect(
            await canvas.findByText(
                'Use an ldaps:// URL, or ldap:// with StartTLS.',
            ),
        ).toBeVisible();
        await expect(
            canvas.getByText('The filter must contain {email}.'),
        ).toBeVisible();
        await expect(
            workspaces.workspacesConnectionsPost,
        ).not.toHaveBeenCalled();
    },
};

/** The directory refused the service account (422): said on its field. */
export const LdapRefused: Story = {
    play: async ({ canvas }) => {
        workspaces.workspacesConnectionsPost.mockRejectedValueOnce(
            refusal('InvalidRequest', 422, {
                fields: { 'ldap.bind_dn': ['the service account was refused'] },
            }),
        );
        await openLdapForm(canvas);
        await fillLdap(canvas, 'ldaps://dc1.acme.com');
        await userEvent.click(canvas.getByRole('button', { name: 'Add' }));
        await waitFor(() =>
            expect(
                canvas.getByLabelText(/^Service account DN/),
            ).toHaveAttribute('aria-invalid', 'true'),
        );
    },
};

/** Changed: an empty service password keeps the current one. */
export const LdapEdited: Story = {
    beforeEach: directoryOnly,
    play: async ({ canvas }) => {
        const it = await directoryItem(canvas);
        await userEvent.click(it.getByRole('button', { name: 'Edit' }));
        const base = await it.findByLabelText(/^Base DN/);
        await userEvent.clear(base);
        await userEvent.type(base, 'DC=acme,DC=com');
        await userEvent.click(it.getByRole('button', { name: 'Save' }));
        await waitFor(() =>
            expect(
                workspaces.workspacesConnectionsConnectionIdPatch,
            ).toHaveBeenCalledWith('w1', 'c5', {
                ldap: {
                    base_dn: 'DC=acme,DC=com',
                    bind_dn: 'CN=busypeople,OU=Services,DC=acme,DC=com',
                    bind_password: undefined,
                    ca_cert: undefined,
                    email_attribute: 'mail',
                    start_tls: false,
                    url: 'ldaps://dc1.acme.com',
                    user_filter: '(mail={email})',
                },
                name: 'Acme AD',
            }),
        );
    },
};

/** Renamed only: its settings are not sent. */
export const LdapRenamed: Story = {
    beforeEach: directoryOnly,
    play: async ({ canvas }) => {
        const it = await directoryItem(canvas);
        await userEvent.click(it.getByRole('button', { name: 'Edit' }));
        const name = await it.findByLabelText(/^Name/);
        await userEvent.clear(name);
        await userEvent.type(name, 'AD');
        await userEvent.click(it.getByRole('button', { name: 'Save' }));
        await waitFor(() =>
            expect(
                workspaces.workspacesConnectionsConnectionIdPatch,
            ).toHaveBeenCalledWith('w1', 'c5', { ldap: undefined, name: 'AD' }),
        );
    },
};

/**
 * Its settings changed while a certificate is set: pasted again, or it
 * would be removed.
 */
export const LdapCertificateAgain: Story = {
    beforeEach: () => {
        workspaces.workspacesConnectionsGet.mockImplementation(() =>
            answer({
                list: [
                    {
                        ...directory,
                        ldap: { ...directory.ldap!, has_ca_cert: true },
                    },
                ],
            }),
        );
    },
    play: async ({ canvas }) => {
        const it = await item(canvas, 'Acme AD');
        await userEvent.click(it.getByRole('button', { name: 'Edit' }));
        await userEvent.type(await it.findByLabelText(/^Base DN/), 'X');
        await userEvent.click(it.getByRole('button', { name: 'Save' }));
        await expect(
            await it.findByText(
                'Paste the certificate again: saving these settings replaces it.',
            ),
        ).toBeVisible();
        await expect(
            workspaces.workspacesConnectionsConnectionIdPatch,
        ).not.toHaveBeenCalled();
    },
};

/** Tested with an email: the user found. */
export const LdapTested: Story = {
    beforeEach: directoryOnly,
    play: async ({ canvas }) => {
        workspaces.workspacesConnectionsConnectionIdTestPost.mockImplementation(
            () =>
                answer({
                    error: null,
                    ok: true,
                    user: {
                        dn: 'CN=Jo,OU=Staff,DC=acme,DC=com',
                        email: 'jo@acme.com',
                        id: 'guid-1',
                    },
                }),
        );
        const it = await directoryItem(canvas);
        await userEvent.type(
            it.getByLabelText(/^Look up a user/),
            'jo@acme.com',
        );
        await userEvent.click(it.getByRole('button', { name: 'Test' }));
        await waitFor(() =>
            expect(
                workspaces.workspacesConnectionsConnectionIdTestPost,
            ).toHaveBeenCalledWith('w1', 'c5', { email: 'jo@acme.com' }),
        );
        await expect(
            await it.findByText('The directory answered.'),
        ).toBeVisible();
        await expect(
            it.getByText(
                'User found: jo@acme.com (CN=Jo,OU=Staff,DC=acme,DC=com)',
            ),
        ).toBeVisible();
    },
};

/** The user found has no email attribute in the directory: said so. */
export const LdapTestedWithoutEmail: Story = {
    beforeEach: directoryOnly,
    play: async ({ canvas }) => {
        workspaces.workspacesConnectionsConnectionIdTestPost.mockImplementation(
            () =>
                answer({
                    error: '',
                    ok: true,
                    user: {
                        dn: 'CN=Jo,OU=Staff,DC=acme,DC=com',
                        email: '',
                        id: 'guid-1',
                    },
                }),
        );
        const it = await directoryItem(canvas);
        await userEvent.type(
            it.getByLabelText(/^Look up a user/),
            'jo@acme.com',
        );
        await userEvent.click(it.getByRole('button', { name: 'Test' }));
        await expect(
            await it.findByText(
                'User found, no email in the directory (CN=Jo,OU=Staff,DC=acme,DC=com)',
            ),
        ).toBeVisible();
    },
};

/** Tested without an email: the service account refused. */
export const LdapTestFails: Story = {
    beforeEach: directoryOnly,
    play: async ({ canvas }) => {
        workspaces.workspacesConnectionsConnectionIdTestPost.mockImplementation(
            () => answer({ error: 'bind', ok: false, user: null }),
        );
        const it = await directoryItem(canvas);
        await userEvent.click(it.getByRole('button', { name: 'Test' }));
        await waitFor(() =>
            expect(
                workspaces.workspacesConnectionsConnectionIdTestPost,
            ).toHaveBeenCalledWith('w1', 'c5', { email: undefined }),
        );
        await expect(
            await it.findByText(/refused the service account/),
        ).toBeVisible();
    },
};
