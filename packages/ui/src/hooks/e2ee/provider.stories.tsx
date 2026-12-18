import * as React from 'react';

import { toBase64 } from '@busypeople/lib/e2ee/bytes';
import type {
    E2eeApi,
    E2eeIdentityOutput,
} from '@busypeople/server/client/api';
import APIContext from '@busypeople/ui/hooks/api/context';
import apiDefault from '@busypeople/ui/hooks/api/default';
import AuthContext, { type User } from '@busypeople/ui/hooks/auth/context';
import authDefault from '@busypeople/ui/hooks/auth/default';
import type {
    ILinkRequest,
    ILinkSession,
} from '@busypeople/ui/hooks/e2ee/context';
import E2EEProvider from '@busypeople/ui/hooks/e2ee/provider';
import useE2EE from '@busypeople/ui/hooks/e2ee/use';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';

const ME = '01900000-0000-7000-8000-0000000000a1';

let servers = 0;

/** A fake e2ee server, in memory, shared by the devices of a story. */
function createServer() {
    const id = ++servers;
    let identity: E2eeIdentityOutput | null = null;
    const packages = new Map<string, number>();
    const links = new Map<string, { payload?: string; public_key: string }>();
    let next = 0;
    const uuid = () =>
        `01900000-0000-7000-8000-${String(id * 1000 + ++next).padStart(12, '0')}`;
    const notFound = () => Promise.reject({ response: { status: 404 } });

    const api = {
        e2eeDevicesIdDelete: (deviceId: string) => {
            identity!.devices = identity!.devices.filter(
                (d) => d.id !== deviceId,
            );
            return Promise.resolve({});
        },
        e2eeDevicesIdKeyPackagesGet: (deviceId: string) =>
            Promise.resolve({ data: { count: packages.get(deviceId) ?? 0 } }),
        e2eeDevicesIdKeyPackagesPost: (
            deviceId: string,
            input: { key_packages?: string[] },
        ) => {
            packages.set(
                deviceId,
                (packages.get(deviceId) ?? 0) +
                    (input.key_packages?.length ?? 0),
            );
            return Promise.resolve({ data: { count: packages.get(deviceId) } });
        },
        e2eeDevicesPost: (input: {
            credential: string;
            name: string;
            signature: string;
        }) => {
            const device = {
                created_at: new Date().toISOString(),
                id: uuid(),
                identity_version: identity!.version,
                user: ME,
                ...input,
            };
            identity!.devices.push(device);
            return Promise.resolve({ data: device });
        },
        // A fresh copy each time, as from a real server.
        e2eeIdentityGet: () =>
            identity
                ? Promise.resolve({
                      data: { ...identity, devices: [...identity.devices] },
                  })
                : notFound(),
        e2eeIdentityPut: (input: { signing_key: string }) => {
            identity = {
                changed_at: new Date().toISOString(),
                devices: [],
                signing_key: input.signing_key,
                user: ME,
                version: (identity?.version ?? 0) + 1,
            };
            return Promise.resolve({ data: identity });
        },
        e2eeLinksIdConsumePost: (linkId: string) => {
            const link = links.get(linkId)!;
            links.delete(linkId);
            return Promise.resolve({ data: { payload: link.payload } });
        },
        e2eeLinksIdGet: (linkId: string) => {
            const link = links.get(linkId);
            return link
                ? Promise.resolve({
                      data: {
                          answered: !!link.payload,
                          expires_at: '2099-01-01T00:00:00Z',
                          id: linkId,
                          public_key: link.public_key,
                      },
                  })
                : notFound();
        },
        e2eeLinksIdPut: (linkId: string, input: { payload: string }) => {
            links.get(linkId)!.payload = input.payload;
            return Promise.resolve({});
        },
        e2eeLinksPost: (input: { public_key: string }) => {
            const linkId = uuid();
            links.set(linkId, { public_key: input.public_key });
            return Promise.resolve({
                data: {
                    answered: false,
                    expires_at: '2099-01-01T00:00:00Z',
                    id: linkId,
                    public_key: input.public_key,
                },
            });
        },
    } as unknown as E2eeApi;

    /** A device the server slips in: not signed by the user. */
    const slipIn = () =>
        identity!.devices.push({
            created_at: new Date().toISOString(),
            credential: toBase64(new Uint8Array(56)),
            id: uuid(),
            identity_version: identity!.version,
            name: 'Intruder',
            signature: toBase64(new Uint8Array(64)),
            user: ME,
        });

    // One browser: its own server URL keeps its secrets apart.
    const Device = ({
        children,
        name,
    }: React.PropsWithChildren<{ name: string }>) => (
        <APIContext.Provider
            value={{
                ...apiDefault,
                e2ee: api,
                serverURL: `https://e2ee-story-${id}-${name}`,
            }}
        >
            <AuthContext.Provider
                value={{
                    ...authDefault,
                    ready: true,
                    user: { id: ME } as User,
                }}
            >
                <E2EEProvider>{children}</E2EEProvider>
            </AuthContext.Provider>
        </APIContext.Provider>
    );

    return { Device, slipIn };
}

/** A device's state and its actions, for the stories to drive. */
function Panel({ label }: { label: string }) {
    const e2ee = useE2EE();
    const [session, setSession] = React.useState<ILinkSession | null>(null);
    const [request, setRequest] = React.useState<ILinkRequest | null>(null);
    const [code, setCode] = React.useState('');
    return (
        <section aria-label={label}>
            <p data-testid="status">{e2ee.status}</p>
            <ul>
                {e2ee.devices.map((d) => (
                    <li key={d.id}>
                        {`${d.name}: ${d.trusted ? 'trusted' : 'untrusted'}${d.current ? ' (this one)' : ''}`}
                    </li>
                ))}
            </ul>
            <button type="button" onClick={() => void e2ee.setUp(label)}>
                set up
            </button>
            <button type="button" onClick={e2ee.refresh}>
                refresh
            </button>
            <button
                type="button"
                onClick={() =>
                    void e2ee.startLink(label).then((s) => {
                        setSession(s);
                        setCode(s.code);
                    })
                }
            >
                link
            </button>
            {session && (
                <output data-testid="fingerprint">{session.fingerprint}</output>
            )}
            <input
                aria-label="code"
                value={code}
                onChange={(e) => setCode(e.target.value)}
            />
            <button
                type="button"
                onClick={() => void e2ee.readLink(code).then(setRequest)}
            >
                read
            </button>
            {request && (
                <>
                    <output data-testid="read-fingerprint">
                        {request.fingerprint}
                    </output>
                    <button type="button" onClick={() => void request.send()}>
                        send
                    </button>
                </>
            )}
        </section>
    );
}

const meta: Meta<typeof Panel> = {
    component: Panel,
    title: 'Hooks/useE2EE',
};

export default meta;
type Story = StoryObj<typeof Panel>;

const TIMEOUT = { timeout: 10_000 };

const first = createServer();

/** No identity yet: setting one up makes this browser its first device. */
export const SetUp: Story = {
    play: async ({ canvas }) => {
        const status = canvas.getByTestId('status');
        await waitFor(() => expect(status).toHaveTextContent('none'), TIMEOUT);
        await userEvent.click(canvas.getByRole('button', { name: 'set up' }));
        await waitFor(() => expect(status).toHaveTextContent('ready'), TIMEOUT);
        await expect(
            canvas.getByText('Laptop: trusted (this one)'),
        ).toBeInTheDocument();
    },
    render: () => (
        <first.Device name="laptop">
            <Panel label="Laptop" />
        </first.Device>
    ),
};

const linked = createServer();

/**
 * A new browser links through an existing device: both show the same
 * fingerprint, and the new one becomes a trusted device. One the server
 * slips in shows as untrusted.
 */
export const LinkAndTrust: Story = {
    play: async ({ canvasElement }) => {
        const laptop = within(
            canvasElement.querySelector<HTMLElement>('[aria-label="Laptop"]')!,
        );
        const phone = within(
            canvasElement.querySelector<HTMLElement>('[aria-label="Phone"]')!,
        );
        await waitFor(
            () =>
                expect(laptop.getByTestId('status')).toHaveTextContent('none'),
            TIMEOUT,
        );
        await userEvent.click(laptop.getByRole('button', { name: 'set up' }));
        await waitFor(
            () =>
                expect(laptop.getByTestId('status')).toHaveTextContent('ready'),
            TIMEOUT,
        );
        // The phone sees an identity it doesn't hold, and asks to link.
        await userEvent.click(phone.getByRole('button', { name: 'refresh' }));
        await waitFor(
            () => expect(phone.getByTestId('status')).toHaveTextContent('link'),
            TIMEOUT,
        );
        await userEvent.click(phone.getByRole('button', { name: 'link' }));
        const fingerprint = await phone.findByTestId(
            'fingerprint',
            {},
            TIMEOUT,
        );
        const code = (
            phone.getByRole('textbox', { name: 'code' }) as HTMLInputElement
        ).value;
        await userEvent.type(
            laptop.getByRole('textbox', { name: 'code' }),
            code,
        );
        await userEvent.click(laptop.getByRole('button', { name: 'read' }));
        await expect(
            await laptop.findByTestId('read-fingerprint', {}, TIMEOUT),
        ).toHaveTextContent(fingerprint.textContent!);
        await userEvent.click(laptop.getByRole('button', { name: 'send' }));
        await waitFor(
            () =>
                expect(phone.getByTestId('status')).toHaveTextContent('ready'),
            TIMEOUT,
        );
        await expect(
            phone.getByText('Phone: trusted (this one)'),
        ).toBeInTheDocument();
        await expect(phone.getByText('Laptop: trusted')).toBeInTheDocument();
        // A device the user never signed: listed, but not trusted.
        linked.slipIn();
        await userEvent.click(laptop.getByRole('button', { name: 'refresh' }));
        await expect(
            await laptop.findByText('Intruder: untrusted', {}, TIMEOUT),
        ).toBeInTheDocument();
    },
    render: () => (
        <>
            <linked.Device name="laptop">
                <Panel label="Laptop" />
            </linked.Device>
            <linked.Device name="phone">
                <Panel label="Phone" />
            </linked.Device>
        </>
    ),
};
