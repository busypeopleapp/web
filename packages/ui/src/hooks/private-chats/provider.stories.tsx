import * as React from 'react';

import type {
    ChatsApi,
    ChatsChatOutput as Chat,
    E2eeApi,
    E2eeIdentityOutput,
} from '@busypeople/server/client/api';
import APIContext from '@busypeople/ui/hooks/api/context';
import apiDefault from '@busypeople/ui/hooks/api/default';
import AuthContext, { type User } from '@busypeople/ui/hooks/auth/context';
import authDefault from '@busypeople/ui/hooks/auth/default';
import ChatsContext from '@busypeople/ui/hooks/chats/context';
import chatsDefault from '@busypeople/ui/hooks/chats/default';
import E2EEProvider from '@busypeople/ui/hooks/e2ee/provider';
import useE2EE from '@busypeople/ui/hooks/e2ee/use';
import PrivateChatsProvider from '@busypeople/ui/hooks/private-chats/provider';
import usePrivateChats from '@busypeople/ui/hooks/private-chats/use';
import WorkspaceContext from '@busypeople/ui/hooks/workspace/context';
import workspaceDefault from '@busypeople/ui/hooks/workspace/default';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';

const ALICE = '01900000-0000-7000-8000-0000000000a1';
const BOB = '01900000-0000-7000-8000-0000000000b1';
const CHAT = '01900000-0000-7000-8000-00000000c001';
const MESSAGE = '01900000-0000-7000-8000-00000000d001';
const WORKSPACE = '01900000-0000-7000-8000-00000000e001';

const notFound = () => Promise.reject({ response: { status: 404 } });
const conflict = () => Promise.reject({ response: { status: 409 } });

/**
 * A fake server, in memory: the e2ee identities and key packages of every
 * user, and a private group chat's members, commits and welcomes.
 */
function createServer() {
    const identities = new Map<string, E2eeIdentityOutput>();
    const packages = new Map<
        string,
        { lastResort?: string; oneTime: string[]; user: string }
    >();
    const commits: { commit: string; epoch: number }[] = [];
    const welcomes: { device: string; id: string; welcome: string }[] = [];
    let next = 0;
    const uuid = () =>
        `01900000-0000-7000-8000-${String(++next).padStart(12, '0')}`;

    const e2ee = (me: string) =>
        ({
            e2eeDevicesIdKeyPackagesGet: (id: string) =>
                Promise.resolve({
                    data: { count: packages.get(id)?.oneTime.length ?? 0 },
                }),
            e2eeDevicesIdKeyPackagesPost: (
                id: string,
                input: { key_packages?: string[]; last_resort?: string },
            ) => {
                const kept = packages.get(id) ?? { oneTime: [], user: me };
                kept.oneTime.push(...(input.key_packages ?? []));
                kept.lastResort = input.last_resort ?? kept.lastResort;
                packages.set(id, kept);
                return Promise.resolve({
                    data: { count: kept.oneTime.length },
                });
            },
            e2eeDevicesPost: (input: {
                credential: string;
                name: string;
                signature: string;
            }) => {
                const identity = identities.get(me)!;
                const device = {
                    created_at: new Date().toISOString(),
                    id: uuid(),
                    identity_version: identity.version,
                    user: me,
                    ...input,
                };
                identity.devices.push(device);
                return Promise.resolve({ data: device });
            },
            e2eeIdentityGet: () => {
                const identity = identities.get(me);
                return identity
                    ? Promise.resolve({
                          data: { ...identity, devices: [...identity.devices] },
                      })
                    : notFound();
            },
            e2eeIdentityPut: (input: { signing_key: string }) => {
                const identity = {
                    changed_at: new Date().toISOString(),
                    devices: [],
                    signing_key: input.signing_key,
                    user: me,
                    version: 1,
                };
                identities.set(me, identity);
                return Promise.resolve({ data: identity });
            },
            e2eeKeyPackagesClaimPost: (input: { users: string[] }) => {
                const list = [];
                for (const [device, kept] of packages) {
                    if (!input.users.includes(kept.user)) continue;
                    const oneTime = kept.oneTime.shift();
                    const key_package = oneTime ?? kept.lastResort;
                    if (!key_package) continue;
                    list.push({
                        device,
                        key_package,
                        last_resort: !oneTime,
                        user: kept.user,
                    });
                }
                return Promise.resolve({ data: { list } });
            },
            // Those with an identity; the others left out.
            e2eeUsersIdentitiesGet: (users: string[]) =>
                Promise.resolve({
                    data: {
                        list: users.flatMap((user) => {
                            const identity = identities.get(user);
                            return identity
                                ? [
                                      {
                                          ...identity,
                                          devices: [...identity.devices],
                                      },
                                  ]
                                : [];
                        }),
                    },
                }),
        }) as unknown as E2eeApi;

    const chats = {
        chatsIdMembersGet: () =>
            Promise.resolve({
                data: {
                    list: [
                        { pending: false, user: ALICE },
                        { pending: true, user: BOB },
                    ],
                },
            }),
        chatsIdMlsCommitsGet: (_w: string, _c: string, from = 0) =>
            Promise.resolve({
                data: { list: commits.filter((c) => c.epoch >= from) },
            }),
        chatsIdMlsCommitsPost: (
            _w: string,
            _c: string,
            input: {
                commit: string;
                epoch: number;
                welcomes?: { device: string; welcome: string }[];
            },
        ) => {
            if (input.epoch !== commits.length) return conflict();
            commits.push({ commit: input.commit, epoch: input.epoch });
            for (const w of input.welcomes ?? []) {
                welcomes.push({ ...w, id: uuid() });
            }
            return Promise.resolve({ data: {} });
        },
        chatsMlsWelcomesGet: (_w: string, device: string) =>
            Promise.resolve({
                data: {
                    list: welcomes
                        .filter((w) => w.device === device)
                        .map((w) => ({ ...w, chat: CHAT, epoch: 1 })),
                },
            }),
        chatsMlsWelcomesWelcomeIdDelete: (_w: string, id: string) => {
            welcomes.splice(
                welcomes.findIndex((w) => w.id === id),
                1,
            );
            return Promise.resolve({});
        },
    } as unknown as ChatsApi;

    // One person's browser, in the private group chat Alice created.
    const Browser = ({
        children,
        user,
    }: React.PropsWithChildren<{ user: string }>) => {
        const chat = {
            created_by: ALICE,
            id: CHAT,
            kind: 'group',
            membership: { pending: user === BOB },
            mls_epoch: 0,
            visibility: 'private',
        } as Chat;
        return (
            <APIContext.Provider
                value={{
                    ...apiDefault,
                    chats,
                    e2ee: e2ee(user),
                    serverURL: `https://private-story-${user}`,
                }}
            >
                <AuthContext.Provider
                    value={{
                        ...authDefault,
                        ready: true,
                        user: { id: user } as User,
                    }}
                >
                    <WorkspaceContext.Provider
                        value={{
                            ...workspaceDefault,
                            workspace: { id: WORKSPACE } as never,
                        }}
                    >
                        <ChatsContext.Provider
                            value={{
                                ...chatsDefault,
                                chats: new Map([[CHAT, chat]]),
                            }}
                        >
                            <E2EEProvider>
                                <PrivateChatsProvider>
                                    {children}
                                </PrivateChatsProvider>
                            </E2EEProvider>
                        </ChatsContext.Provider>
                    </WorkspaceContext.Provider>
                </AuthContext.Provider>
            </APIContext.Provider>
        );
    };

    return {
        Browser,
        /** The welcomes waiting for a device. */
        welcomeCount: () => welcomes.length,
    };
}

/** Sends the sealed message from one browser to the other. */
let sealed: { ciphertext: string; epoch: number } | null = null;

function Panel({ label, user }: { label: string; user: string }) {
    const e2ee = useE2EE();
    const privateChats = usePrivateChats();
    const [read, setRead] = React.useState('');
    return (
        <section aria-label={label}>
            <p data-testid="e2ee">{e2ee.status}</p>
            <p data-testid="chat">{privateChats.chatState(CHAT)}</p>
            <button type="button" onClick={() => void e2ee.setUp(label)}>
                set up
            </button>
            <button
                type="button"
                onClick={() =>
                    privateChats.watch({
                        created_by: ALICE,
                        id: CHAT,
                        membership: { pending: user === BOB },
                        mls_epoch: 0,
                        visibility: 'private',
                    } as Chat)
                }
            >
                open chat
            </button>
            <button
                type="button"
                onClick={() =>
                    void privateChats
                        .seal(CHAT, MESSAGE, { body: `hello from ${label}` })
                        .then((s) => {
                            sealed = s;
                        })
                }
            >
                send
            </button>
            <button
                type="button"
                onClick={() => {
                    const result = privateChats.open(CHAT, {
                        ...sealed!,
                        id: MESSAGE,
                        user: user === ALICE ? BOB : ALICE,
                    });
                    setRead(
                        'content' in result
                            ? result.content.body
                            : result.failure,
                    );
                }}
            >
                read
            </button>
            <output data-testid="read">{read}</output>
        </section>
    );
}

const meta: Meta<typeof Panel> = {
    component: Panel,
    title: 'Hooks/usePrivateChats',
};

export default meta;
type Story = StoryObj<typeof Panel>;

const TIMEOUT = { timeout: 15_000 };
const server = createServer();

/**
 * Alice creates a private group with Bob: her browser makes the group and
 * adds Bob's device, Bob's browser joins from its welcome, and each reads
 * what the other sends.
 */
export const GroupRoundTrip: Story = {
    play: async ({ canvasElement }) => {
        const panel = (name: string) =>
            within(
                canvasElement.querySelector<HTMLElement>(
                    `[aria-label="${name}"]`,
                )!,
            );
        const alice = panel('Alice');
        const bob = panel('Bob');
        for (const p of [alice, bob]) {
            await waitFor(
                () => expect(p.getByTestId('e2ee')).toHaveTextContent('none'),
                TIMEOUT,
            );
            await userEvent.click(p.getByRole('button', { name: 'set up' }));
            await waitFor(
                () => expect(p.getByTestId('e2ee')).toHaveTextContent('ready'),
                TIMEOUT,
            );
        }
        // Alice's browser makes the group and adds Bob's device.
        await userEvent.click(alice.getByRole('button', { name: 'open chat' }));
        await waitFor(
            () => expect(alice.getByTestId('chat')).toHaveTextContent('ready'),
            TIMEOUT,
        );
        // Bob's joins from the welcome, once it's in: Alice's group is ready
        // before her commit reaches the server, and no realtime event tells
        // Bob's browser here.
        await waitFor(
            () => expect(server.welcomeCount()).toBeGreaterThan(0),
            TIMEOUT,
        );
        await userEvent.click(bob.getByRole('button', { name: 'open chat' }));
        await waitFor(
            () => expect(bob.getByTestId('chat')).toHaveTextContent('ready'),
            TIMEOUT,
        );
        await userEvent.click(alice.getByRole('button', { name: 'send' }));
        await waitFor(() => expect(sealed).not.toBeNull(), TIMEOUT);
        await userEvent.click(bob.getByRole('button', { name: 'read' }));
        await expect(bob.getByTestId('read')).toHaveTextContent(
            'hello from Alice',
        );
        // And back.
        sealed = null;
        await userEvent.click(bob.getByRole('button', { name: 'send' }));
        await waitFor(() => expect(sealed).not.toBeNull(), TIMEOUT);
        await userEvent.click(alice.getByRole('button', { name: 'read' }));
        await expect(alice.getByTestId('read')).toHaveTextContent(
            'hello from Bob',
        );
    },
    render: () => (
        <>
            <server.Browser user={ALICE}>
                <Panel label="Alice" user={ALICE} />
            </server.Browser>
            <server.Browser user={BOB}>
                <Panel label="Bob" user={BOB} />
            </server.Browser>
        </>
    ),
};
