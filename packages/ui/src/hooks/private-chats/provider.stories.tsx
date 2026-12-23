import * as React from 'react';

import type { IRealtimeConnection } from '@busypeople/lib/realtime/client';
import type {
    ChatsApi,
    ChatsChatOutput as Chat,
    E2eeApi,
    E2eeBackupOutput,
    E2eeIdentityOutput,
} from '@busypeople/server/client/api';
import APIContext from '@busypeople/ui/hooks/api/context';
import apiDefault from '@busypeople/ui/hooks/api/default';
import AuthContext, { type User } from '@busypeople/ui/hooks/auth/context';
import authDefault from '@busypeople/ui/hooks/auth/default';
import ChatsContext from '@busypeople/ui/hooks/chats/context';
import chatsDefault from '@busypeople/ui/hooks/chats/default';
import BackupProvider from '@busypeople/ui/hooks/e2ee-backup/provider';
import useBackup from '@busypeople/ui/hooks/e2ee-backup/use';
import E2EEProvider from '@busypeople/ui/hooks/e2ee/provider';
import useE2EE from '@busypeople/ui/hooks/e2ee/use';
import PrivateChatsProvider from '@busypeople/ui/hooks/private-chats/provider';
import usePrivateChats from '@busypeople/ui/hooks/private-chats/use';
import RealtimeContext from '@busypeople/ui/hooks/realtime/context';
import realtimeDefault from '@busypeople/ui/hooks/realtime/default';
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
const unavailable = () => Promise.reject({ response: { status: 503 } });
const conflict = () => Promise.reject({ response: { status: 409 } });

/**
 * A fake server, in memory: the e2ee identities and key packages of every
 * user, and a private group chat's members, commits and welcomes.
 *
 * @param others - Members without encryption, between Alice and Bob.
 */
function createServer(others = 0) {
    /** How many times the browsers asked for each. */
    const reads = { commits: 0, identities: 0, welcomes: 0 };
    /** Whose identity can't be read: the route fails when asked for it. */
    const failing: { identity: null | string } = { identity: null };
    /** Devices the identities leave out, as read before they were added. */
    const unknown = new Set<string>();
    const members = [
        { pending: false, user: ALICE },
        ...Array.from({ length: others }, (_, i) => ({
            pending: true,
            user: `01900000-0000-7000-8000-${String(i).padStart(12, 'f')}`,
        })),
        { pending: true, user: BOB },
    ];
    const identities = new Map<string, E2eeIdentityOutput>();
    const packages = new Map<
        string,
        { lastResort?: string; oneTime: string[]; user: string }
    >();
    const commits: { commit: string; epoch: number }[] = [];
    const welcomes: { device: string; id: string; welcome: string }[] = [];
    /** Each user's key backup, and the links between their devices. */
    const backups = new Map<
        string,
        { backup: E2eeBackupOutput; chunks: { chunk: string; id: string }[] }
    >();
    const backupReads = { count: 0, failing: false };
    const links = new Map<string, { payload?: string; public_key: string }>();
    let next = 0;
    const uuid = () =>
        `01900000-0000-7000-8000-${String(++next).padStart(12, '0')}`;

    const e2ee = (me: string) =>
        ({
            e2eeBackupChunksGet: () => {
                backupReads.count++;
                return backupReads.failing
                    ? unavailable()
                    : Promise.resolve({
                          data: { list: [...(backups.get(me)?.chunks ?? [])] },
                      });
            },
            e2eeBackupChunksPost: (input: { chunk: string }) => {
                backups.get(me)!.chunks.push({ ...input, id: uuid() });
                return Promise.resolve({ data: {} });
            },
            e2eeBackupGet: () => {
                const kept = backups.get(me);
                return kept
                    ? Promise.resolve({ data: { ...kept.backup } })
                    : notFound();
            },
            e2eeBackupPut: (input: object) => {
                const backup = { ...input, version: 1 } as E2eeBackupOutput;
                backups.set(me, { backup, chunks: [] });
                return Promise.resolve({ data: backup });
            },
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
            e2eeLinksIdConsumePost: (id: string) =>
                Promise.resolve({ data: { payload: links.get(id)!.payload } }),
            e2eeLinksIdGet: (id: string) => {
                const { payload, public_key } = links.get(id)!;
                return Promise.resolve({
                    data: { answered: !!payload, id, public_key },
                });
            },
            e2eeLinksIdPut: (id: string, input: { payload: string }) => {
                links.get(id)!.payload = input.payload;
                return Promise.resolve({});
            },
            e2eeLinksPost: (input: { public_key: string }) => {
                const id = uuid();
                links.set(id, input);
                return Promise.resolve({ data: { id, ...input } });
            },
            // Those with an identity; the others left out.
            e2eeUsersIdentitiesGet: (users: string[]) => {
                reads.identities++;
                if (failing.identity && users.includes(failing.identity)) {
                    return unavailable();
                }
                return Promise.resolve({
                    data: {
                        list: users.flatMap((user) => {
                            const identity = identities.get(user);
                            return identity
                                ? [
                                      {
                                          ...identity,
                                          devices: identity.devices.filter(
                                              (d) => !unknown.has(d.id),
                                          ),
                                      },
                                  ]
                                : [];
                        }),
                    },
                });
            },
        }) as unknown as E2eeApi;

    const chats = {
        chatsIdMembersGet: (_w: string, _c: string, range = 'items=0-99') => {
            const [first, last] = range.replace('items=', '').split('-');
            return Promise.resolve({
                data: { list: members.slice(Number(first), Number(last) + 1) },
            });
        },
        chatsIdMlsCommitsGet: (_w: string, _c: string, from = 0) => {
            reads.commits++;
            return Promise.resolve({
                data: { list: commits.filter((c) => c.epoch >= from) },
            });
        },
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
        chatsMlsWelcomesGet: (_w: string, device: string) => {
            reads.welcomes++;
            return Promise.resolve({
                data: {
                    list: welcomes
                        .filter((w) => w.device === device)
                        .map((w) => ({ ...w, chat: CHAT, epoch: 1 })),
                },
            });
        },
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
        backup = false,
        children,
        lists,
        name,
        user,
    }: React.PropsWithChildren<{
        /** With the user's key backup. */
        backup?: boolean;
        /** The chats and their counts, as the list has them now. */
        lists?: Partial<React.ContextType<typeof ChatsContext>>;
        /** Where it keeps its secrets: another one for another browser. */
        name?: string;
        user: string;
    }>) => {
        // One for the browser's life: another one reads everything again.
        const e2eeAPI = React.useMemo(() => e2ee(user), [user]);
        const Backup = backup ? BackupProvider : React.Fragment;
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
                    e2ee: e2eeAPI,
                    serverURL: `https://private-story-${name ?? user}`,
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
                                ...lists,
                            }}
                        >
                            <E2EEProvider>
                                <Backup>
                                    <PrivateChatsProvider>
                                        {children}
                                    </PrivateChatsProvider>
                                </Backup>
                            </E2EEProvider>
                        </ChatsContext.Provider>
                    </WorkspaceContext.Provider>
                </AuthContext.Provider>
            </APIContext.Provider>
        );
    };

    return {
        backupReads,
        Browser,
        /** The chunks of a user's backup. */
        chunkCount: (user: string) => backups.get(user)?.chunks.length ?? 0,
        /** How many commits changed the group. */
        commitCount: () => commits.length,
        /** The devices of a user, as registered. */
        devicesOf: (user: string) =>
            (identities.get(user)?.devices ?? []).map((d) => d.id),
        failing,
        reads,
        unknown,
        /** The welcomes waiting for a device. */
        welcomeCount: () => welcomes.length,
    };
}

/** Sends the sealed message from one browser to the other. */
let sealed: { ciphertext: string; epoch: number } | null = null;

function Panel({
    active = false,
    epoch = 0,
    label,
    user,
}: {
    /** An active member of the chat, whoever it is. */
    active?: boolean;
    /** The epoch of the chat's group when opened: 0, not founded yet. */
    epoch?: number;
    label: string;
    user: string;
}) {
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
                        membership: { pending: user === BOB && !active },
                        mls_epoch: epoch,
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

// Bob is on the second page of identities, read apart from Alice's.
const unreadServer = createServer(99);

/**
 * Bob's identity can't be read while Alice's browser checks the group: it
 * changes nothing (Bob's device stays in), then reads it again the next
 * time, without waiting for the failure to be forgotten.
 */
export const UnreadIdentities: Story = {
    play: async ({ canvasElement }) => {
        const { commitCount, failing, reads, welcomeCount } = unreadServer;
        const settle = () => new Promise((resolve) => setTimeout(resolve, 500));
        const panel = (name: string) =>
            within(
                canvasElement.querySelector<HTMLElement>(
                    `[aria-label="${name}"]`,
                )!,
            );
        const alice = panel('Alice');
        const bob = panel('Bob');
        const click = (p: typeof alice, name: string) =>
            userEvent.click(p.getByRole('button', { name }));
        const shows = (p: typeof alice, id: string, text: string) =>
            waitFor(
                () => expect(p.getByTestId(id)).toHaveTextContent(text),
                TIMEOUT,
            );
        for (const p of [alice, bob]) {
            await shows(p, 'e2ee', 'none');
            await click(p, 'set up');
            await shows(p, 'e2ee', 'ready');
        }
        await click(alice, 'open chat');
        await waitFor(() => expect(welcomeCount()).toBe(1), TIMEOUT);
        await click(bob, 'open chat');
        await shows(bob, 'chat', 'ready');
        await settle();
        await expect(commitCount()).toBe(1);

        // Later: the identities read before are too old to be used.
        // By hand: the interactions recorder reads the clock too, and never
        // ends with a spy on it.
        const clock = Date.now;
        Date.now = () => clock() + 60_000;
        try {
            failing.identity = BOB;
            let { identities } = reads;
            await click(alice, 'open chat');
            await waitFor(
                () => expect(reads.identities).toBeGreaterThan(identities),
                TIMEOUT,
            );
            await settle();
            await expect(commitCount()).toBe(1);

            failing.identity = null;
            ({ identities } = reads);
            await click(alice, 'open chat');
            await waitFor(
                () => expect(reads.identities).toBeGreaterThan(identities),
                TIMEOUT,
            );
            await settle();
            await expect(commitCount()).toBe(1);
        } finally {
            Date.now = clock;
            failing.identity = null;
        }

        // Bob's device is still in the group: it reads what Alice sends.
        sealed = null;
        await click(alice, 'send');
        await waitFor(() => expect(sealed).not.toBeNull(), TIMEOUT);
        await click(bob, 'read');
        await expect(bob.getByTestId('read')).toHaveTextContent(
            'hello from Alice',
        );
    },
    render: () => (
        <>
            <unreadServer.Browser user={ALICE}>
                <Panel label="Alice" user={ALICE} />
            </unreadServer.Browser>
            <unreadServer.Browser user={BOB}>
                <Panel label="Bob" user={BOB} />
            </unreadServer.Browser>
        </>
    ),
};

const awayServer = createServer();
const connects = new Set<(info: IRealtimeConnection) => void>();
const awayRealtime = {
    ...realtimeDefault,
    onConnected: (listener: (info: IRealtimeConnection) => void) => {
        connects.add(listener);
        return () => connects.delete(listener);
    },
};
/** The chats list and its counts, new ones each time they are read. */
const readLists = () => ({
    chats: new Map([
        [
            CHAT,
            {
                created_by: ALICE,
                id: CHAT,
                kind: 'group',
                membership: { pending: false },
                mls_epoch: 0,
                visibility: 'private',
            } as Chat,
        ],
    ]),
    unread: new Map([
        [
            CHAT,
            {
                chat: CHAT,
                last_read_seq: 0,
                last_seq: 0,
                mentions: 0,
                threads: 0,
                unread: 0,
            },
        ],
    ]),
});

/** Alice's browser, whose lists are read again with a button for each. */
const Away = () => {
    const [lists, setLists] = React.useState(readLists);
    return (
        <RealtimeContext.Provider value={awayRealtime}>
            <button
                type="button"
                onClick={() =>
                    setLists((l) => ({ ...l, chats: readLists().chats }))
                }
            >
                chats read
            </button>
            <button
                type="button"
                onClick={() =>
                    setLists((l) => ({ ...l, unread: readLists().unread }))
                }
            >
                counts read
            </button>
            <awayServer.Browser lists={lists} user={ALICE}>
                <Panel label="Alice" user={ALICE} />
            </awayServer.Browser>
        </RealtimeContext.Provider>
    );
};

/**
 * Back after a cut, the encryption's changes never come again: the welcomes
 * are read at once, and each chat's commits once its list and counts are
 * the new ones. New lists alone read nothing.
 */
export const CatchesUpAfterACut: Story = {
    play: async ({ canvas }) => {
        const { reads } = awayServer;
        const settle = () => new Promise((resolve) => setTimeout(resolve, 200));
        const click = (name: string) =>
            userEvent.click(canvas.getByRole('button', { name }));
        await waitFor(
            () => expect(canvas.getByTestId('e2ee')).toHaveTextContent('none'),
            TIMEOUT,
        );
        await click('set up');
        await waitFor(
            () => expect(canvas.getByTestId('e2ee')).toHaveTextContent('ready'),
            TIMEOUT,
        );
        // Commits are only read once this device has the chat's group.
        await click('open chat');
        await waitFor(
            () => expect(canvas.getByTestId('chat')).toHaveTextContent('ready'),
            TIMEOUT,
        );
        await waitFor(() => expect(reads.commits).toBeGreaterThan(0), TIMEOUT);
        await waitFor(() => expect(reads.welcomes).toBeGreaterThan(0), TIMEOUT);
        await settle();
        let { commits, welcomes } = reads;
        await click('chats read');
        await click('counts read');
        await settle();
        await expect(reads).toMatchObject({ commits, welcomes });

        for (const l of [...connects]) l({ missed: false, reconnected: true });
        await waitFor(() => expect(reads.welcomes).toBeGreaterThan(welcomes));
        await click('chats read');
        await settle();
        await expect(reads.commits).toBe(commits);
        await click('counts read');
        await waitFor(() => expect(reads.commits).toBeGreaterThan(commits));
        // Once for a cut.
        await settle();
        ({ commits, welcomes } = reads);
        await click('chats read');
        await click('counts read');
        await settle();
        await expect(reads).toMatchObject({ commits, welcomes });
    },
    render: () => <Away />,
};

/** Alice's identity, for her second browser (as her first one links it). */
let linked: { secretKey: Uint8Array; version: number } | null = null;

/** Links Alice's second browser with her first one's identity. */
function LinkPanel() {
    const e2ee = useE2EE();
    return (
        <button
            type="button"
            onClick={() => void e2ee.adopt(linked!, 'Alice 2')}
        >
            link
        </button>
    );
}

/** Gives Alice's identity to her second browser. */
function SharePanel() {
    const e2ee = useE2EE();
    return (
        <button
            type="button"
            onClick={() =>
                void e2ee.getSecrets().then((s) => {
                    linked = s?.identity ?? null;
                })
            }
        >
            share
        </button>
    );
}

/** The list and its counts, with the devices digest of the chat. */
const digestLists = (devices: string) => {
    const { chats, unread } = readLists();
    return {
        chats,
        unread: new Map([[CHAT, { ...unread.get(CHAT)!, devices }]]),
    };
};

/** Alice's two browsers and Bob's, all in the group. */
function createDevicesStory() {
    const server = createServer();
    const Devices = () => {
        // Alice's first browser, opened again with a button.
        const [round, setRound] = React.useState(0);
        const lists = React.useMemo(() => digestLists('two devices'), []);
        return (
            <>
                <button type="button" onClick={() => setRound((r) => r + 1)}>
                    reload Alice
                </button>
                <server.Browser
                    key={round}
                    lists={round > 0 ? lists : undefined}
                    name="devices-a1"
                    user={ALICE}
                >
                    <Panel active label="Alice" user={ALICE} />
                    <SharePanel />
                </server.Browser>
                <server.Browser name="devices-a2" user={ALICE}>
                    <Panel active epoch={1} label="Alice 2" user={ALICE} />
                    <LinkPanel />
                </server.Browser>
                <server.Browser name="devices-b" user={BOB}>
                    <Panel active label="Bob" user={BOB} />
                </server.Browser>
            </>
        );
    };

    /**
     * Alice and Bob in the group, then Alice's second browser linked and
     * added by her first one, while Bob's knows her identity from before.
     */
    const start = async (canvas: ReturnType<typeof within>) => {
        const panel = (name: string) =>
            within(canvas.getByRole('region', { name }));
        const click = (p: typeof canvas, name: string) =>
            userEvent.click(p.getByRole('button', { name }));
        const shows = (name: string, id: string, text: string) =>
            waitFor(
                () =>
                    expect(panel(name).getByTestId(id)).toHaveTextContent(text),
                TIMEOUT,
            );
        const commits = (count: number) =>
            waitFor(() => expect(server.commitCount()).toBe(count), TIMEOUT);
        const settle = () => new Promise((resolve) => setTimeout(resolve, 500));

        for (const name of ['Alice', 'Bob']) {
            await shows(name, 'e2ee', 'none');
            await click(panel(name), 'set up');
            await shows(name, 'e2ee', 'ready');
        }
        await click(panel('Alice'), 'open chat');
        await waitFor(() => expect(server.welcomeCount()).toBe(1), TIMEOUT);
        await click(panel('Bob'), 'open chat');
        await shows('Bob', 'chat', 'ready');
        await settle();
        await commits(1);

        linked = null;
        await click(canvas, 'share');
        await waitFor(() => expect(linked).not.toBeNull(), TIMEOUT);
        await click(canvas, 'link');
        await shows('Alice 2', 'e2ee', 'ready');
        await later(async () => {
            await click(panel('Alice'), 'open chat');
            await commits(2);
            await settle();
        });
        await click(panel('Alice 2'), 'open chat');
        await shows('Alice 2', 'chat', 'ready');
        return { click, commits, panel, settle, shows };
    };
    return { Devices, server, start };
}

/**
 * Runs something a minute later: the identities read before are too old to
 * be used. By hand: the interactions recorder reads the clock too, and never
 * ends with a spy on it.
 */
async function later(task: () => Promise<void>) {
    const clock = Date.now;
    Date.now = () => clock() + 60_000;
    try {
        await task();
    } finally {
        Date.now = clock;
    }
}

const added = createDevicesStory();

/**
 * A device is added by another app while Bob's browser still has its
 * owner's identity from before: his browser doesn't take it out.
 */
export const KeepsADeviceJustAdded: Story = {
    play: async ({ canvas }) => {
        const { click, commits, panel, settle, shows } =
            await added.start(canvas);
        await click(panel('Bob'), 'open chat');
        await settle();
        await commits(2);
        // Still in the group: it reads what Bob sends.
        sealed = null;
        await click(panel('Bob'), 'send');
        await waitFor(() => expect(sealed).not.toBeNull(), TIMEOUT);
        await click(panel('Alice 2'), 'open chat');
        await shows('Alice 2', 'chat', 'ready');
        await click(panel('Alice 2'), 'read');
        await expect(panel('Alice 2').getByTestId('read')).toHaveTextContent(
            'hello from Bob',
        );
    },
    render: () => <added.Devices />,
};

const removed = createDevicesStory();

/**
 * A device taken out by an app that didn't know it (an older version) gets
 * back in once another browser of the chat opens, though the chat's devices
 * are the same as when it last checked them.
 */
export const LetsARemovedDeviceBackIn: Story = {
    play: async ({ canvas }) => {
        const { click, commits, panel, settle, shows } =
            await removed.start(canvas);
        // Alice's browser opens again: the group matches these devices.
        await click(canvas, 'reload Alice');
        await shows('Alice', 'chat', 'ready');
        await settle();
        await commits(2);

        const [, second] = removed.server.devicesOf(ALICE);
        removed.server.unknown.add(second);
        await later(async () => {
            await click(panel('Bob'), 'open chat');
            await commits(3);
            await settle();
        });
        removed.server.unknown.clear();
        await click(panel('Alice 2'), 'open chat');
        await shows('Alice 2', 'chat', 'waiting');

        await click(canvas, 'reload Alice');
        await commits(4);
        await click(panel('Alice 2'), 'open chat');
        await shows('Alice 2', 'chat', 'ready');
    },
    render: () => <removed.Devices />,
};

/** The link code shown by the new browser, read by the other. */
let linkCode = '';

/** Backs up a browser's keys, and links another one to it. */
function BackupPanel({ label }: { label: string }) {
    const e2ee = useE2EE();
    const backup = useBackup();
    return (
        <section aria-label={`${label}, link`}>
            <p data-testid="backup">{backup.status}</p>
            <button
                type="button"
                onClick={() => void backup.setUp('A long master password')}
            >
                back up
            </button>
            <button type="button" onClick={e2ee.refresh}>
                refresh
            </button>
            <button
                type="button"
                onClick={() =>
                    void e2ee.startLink(label).then((s) => {
                        linkCode = s.code;
                    })
                }
            >
                ask to link
            </button>
            <button
                type="button"
                onClick={() =>
                    void e2ee.readLink(linkCode).then((r) => r.send())
                }
            >
                accept the link
            </button>
        </section>
    );
}

/** Alice's laptop and Bob's browser, then Alice's phone, which can reload. */
function createLinked(name: string) {
    const server = createServer();
    function Browsers() {
        const [loads, setLoads] = React.useState(0);
        return (
            <>
                <server.Browser backup name={`${name}-laptop`} user={ALICE}>
                    <Panel label="Laptop" user={ALICE} />
                    <BackupPanel label="Laptop" />
                </server.Browser>
                <server.Browser name={`${name}-bob`} user={BOB}>
                    <Panel label="Bob" user={BOB} />
                </server.Browser>
                <server.Browser
                    backup
                    key={loads}
                    name={`${name}-phone`}
                    user={ALICE}
                >
                    <Panel epoch={1} label="Phone" user={ALICE} />
                    <BackupPanel label="Phone" />
                </server.Browser>
                <button type="button" onClick={() => setLoads((n) => n + 1)}>
                    reload the phone
                </button>
            </>
        );
    }

    const act = (canvasElement: HTMLElement) => {
        const panel = (label: string) =>
            within(
                canvasElement.querySelector<HTMLElement>(
                    `[aria-label="${label}"]`,
                )!,
            );
        const click = (label: string, button: string) =>
            userEvent.click(panel(label).getByRole('button', { name: button }));
        const shows = (label: string, id: string, text: string) =>
            waitFor(
                () =>
                    expect(panel(label).getByTestId(id)).toHaveTextContent(
                        text,
                    ),
                TIMEOUT,
            );
        return { click, shows };
    };

    /**
     * Bob writes to Alice's laptop, which backs up its keys; then Alice's
     * phone is linked from it.
     */
    const link = async (canvasElement: HTMLElement) => {
        const { click, shows } = act(canvasElement);
        for (const label of ['Laptop', 'Bob']) {
            await shows(label, 'e2ee', 'none');
            await click(label, 'set up');
            await shows(label, 'e2ee', 'ready');
        }
        await click('Laptop', 'open chat');
        await shows('Laptop', 'chat', 'ready');
        await waitFor(
            () => expect(server.welcomeCount()).toBeGreaterThan(0),
            TIMEOUT,
        );
        await click('Bob', 'open chat');
        await shows('Bob', 'chat', 'ready');
        sealed = null;
        await click('Bob', 'send');
        await waitFor(() => expect(sealed).not.toBeNull(), TIMEOUT);

        await click('Laptop, link', 'back up');
        await shows('Laptop, link', 'backup', 'ready');
        // The identity, then the chat's read keys.
        await waitFor(() => expect(server.chunkCount(ALICE)).toBe(2), TIMEOUT);

        await click('Phone, link', 'refresh');
        await shows('Phone', 'e2ee', 'link');
        linkCode = '';
        await click('Phone, link', 'ask to link');
        await waitFor(() => expect(linkCode).not.toBe(''), TIMEOUT);
        await click('Laptop, link', 'accept the link');
        await shows('Phone', 'e2ee', 'ready');
        await shows('Phone, link', 'backup', 'ready');
    };

    return { act, Browsers, link, server };
}

const history = createLinked('history');

/**
 * Alice's phone, linked from her laptop, which has a backup, reads what Bob
 * sent before: it isn't in the chat's group yet, and asked for no password.
 */
export const LinkedReadsTheHistory: Story = {
    play: async ({ canvasElement }) => {
        await history.link(canvasElement);
        const { click, shows } = history.act(canvasElement);
        await click('Phone', 'open chat');
        await shows('Phone', 'chat', 'waiting');
        await click('Phone', 'read');
        await shows('Phone', 'read', 'hello from Bob');
        // Read once, and nothing sent back that the backup already has.
        await expect(history.server.backupReads.count).toBe(1);
        await expect(history.server.chunkCount(ALICE)).toBe(2);
    },
    render: () => <history.Browsers />,
};

const retried = createLinked('retried');

/**
 * The backup can't be read when the phone is linked: the link works all the
 * same, and the history is read the next time the page loads.
 */
export const LinkedReadsTheHistoryLater: Story = {
    play: async ({ canvas, canvasElement }) => {
        const { backupReads } = retried.server;
        backupReads.failing = true;
        await retried.link(canvasElement);
        const { click, shows } = retried.act(canvasElement);
        await click('Phone', 'open chat');
        await shows('Phone', 'chat', 'waiting');
        await click('Phone', 'read');
        await shows('Phone', 'read', 'missing-key');

        backupReads.failing = false;
        await userEvent.click(
            canvas.getByRole('button', { name: 'reload the phone' }),
        );
        await click('Phone', 'open chat');
        await shows('Phone', 'chat', 'waiting');
        await click('Phone', 'read');
        await shows('Phone', 'read', 'hello from Bob');
    },
    render: () => <retried.Browsers />,
};
