import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router';

import CallNodes from '@busypeople/app/pages/admin/call-nodes/index';
import type {
    CallnodesKeyOutput,
    CallnodesNodeOutput,
} from '@busypeople/server/client/api';
import APIContext, { type IAPIValue } from '@busypeople/ui/hooks/api/context';
import apiDefault from '@busypeople/ui/hooks/api/default';
import I18NProvider from '@busypeople/ui/hooks/i18n/provider';

import { afterEach, describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';

const KEY = 'bpn_only-once';

const sfu: CallnodesNodeOutput = {
    accepts_calls: true,
    bandwidth_out: 4_200_000,
    calls: 2,
    capacity: 120,
    cpu: 12.4,
    devices: 7,
    down_since: null,
    embedded: false,
    from_init: false,
    health: 'up',
    id: 'sfu-id',
    in_use: true,
    key_conflict_at: null,
    key_pending: false,
    kind: 'sfu',
    last_seen_at: new Date().toISOString(),
    load_at: new Date().toISOString(),
    name: 'sfu-1',
    public_ips: ['192.0.2.1'],
    region: 'fr',
    relays: null,
    state: 'active',
    state_changed_at: '2026-12-25T10:00:00Z',
    turn_urls: null as unknown as string[],
    url: 'wss://sfu-1.example.com',
    version: 'v1.12.0',
};
const turn: CallnodesNodeOutput = {
    ...sfu,
    accepts_calls: null,
    calls: null,
    devices: null,
    id: 'turn-id',
    in_use: false,
    kind: 'turn',
    name: 'turn-1',
    relays: 0,
    turn_urls: ['turn:turn-1.example.com:3478'],
    url: null,
};
/** Just registered: nothing is known of it yet. */
const fresh: CallnodesNodeOutput = {
    ...sfu,
    accepts_calls: false,
    bandwidth_out: null,
    calls: 0,
    cpu: null,
    devices: 0,
    health: 'registered',
    id: 'new-id',
    in_use: false,
    last_seen_at: null,
    load_at: null,
    name: 'sfu-2',
    public_ips: null as unknown as string[],
    version: null,
};
const keys: CallnodesKeyOutput[] = ['room', 'turn'].map((kind) => ({
    created_at: '2026-12-01T10:00:00Z',
    id: `${kind}-key`,
    kind,
    next_rotation_at: '2027-03-01T10:00:00Z',
    previous_valid_until: null,
    rotatable: true,
    rotating: false,
    waiting_nodes: [],
}));

/** An error of the server, as axios gives it. */
const refusal = (status: number, data: object) =>
    Object.assign(new Error(String(status)), { response: { data, status } });

/** An API whose nodes and keys the tests change. */
function fakeApi(nodes: CallnodesNodeOutput[]) {
    const state = { keys, nodes };
    const find = (id: string) => state.nodes.find((n) => n.id === id)!;
    const api = {
        callsKeysGet: vi.fn(() =>
            Promise.resolve({ data: { list: state.keys } }),
        ),
        callsKeysKindRotatePost: vi.fn((_kind: string, _input: object) =>
            Promise.resolve({ data: state.keys[0] }),
        ),
        // Two a page, to see that every page is read.
        callsNodesGet: vi.fn((range: string) => {
            const start = Number(/items=(\d+)/.exec(range)?.[1]);
            const list = state.nodes.slice(start, start + 2);
            const total = state.nodes.length;
            const end = start + list.length - 1;
            return Promise.resolve({
                data: { list },
                headers: { 'content-range': `items ${start}-${end}/${total}` },
                status: total > 2 ? 206 : 200,
            });
        }),
        callsNodesIdDelete: vi.fn((id: string, _force?: boolean) => {
            state.nodes = state.nodes.filter((n) => n.id !== id);
            return Promise.resolve({});
        }),
        callsNodesIdKeyPost: vi.fn((id: string, _input: object) =>
            Promise.resolve({
                data: {
                    control_url: 'https://api.example.com',
                    key: KEY,
                    node: find(id),
                },
            }),
        ),
        callsNodesIdPatch: vi.fn(
            (id: string, patch: Partial<CallnodesNodeOutput>) => {
                state.nodes = state.nodes.map((n) =>
                    n.id === id ? { ...n, ...patch } : n,
                );
                return Promise.resolve({ data: find(id) });
            },
        ),
        callsNodesPost: vi.fn((_input: object) => {
            state.nodes = [...state.nodes, fresh];
            return Promise.resolve({
                data: {
                    control_url: 'https://api.example.com',
                    key: KEY,
                    node: fresh,
                },
            });
        }),
    };
    return { api, state };
}

let root: null | Root = null;
let host: HTMLElement | null = null;

function render(calls: object, search = '') {
    host = document.createElement('div');
    document.body.append(host);
    root = createRoot(host);
    root.render(
        <MemoryRouter initialEntries={[`/instance/nodes${search}`]}>
            <I18NProvider>
                <APIContext.Provider
                    value={{ ...apiDefault, calls } as unknown as IAPIValue}
                >
                    <CallNodes />
                </APIContext.Provider>
            </I18NProvider>
        </MemoryRouter>,
    );
}

const button = (name: string) =>
    page.getByRole('button', { exact: true, name });
/** The page seen again: read at once, without waiting for the next turn. */
const readAgain = () => document.dispatchEvent(new Event('visibilitychange'));
const text = (value: RegExp | string) => page.getByText(value);

afterEach(() => {
    root?.unmount();
    host?.remove();
    root = null;
    host = null;
});

describe('Call nodes', () => {
    it('says what nodes are for when there is none', async () => {
        render(fakeApi([]).api);
        await expect
            .element(text(/Nodes are the servers that carry the calls/).first())
            .toBeInTheDocument();
        await expect
            .element(text(/It doesn’t start a server/).first())
            .toBeInTheDocument();
    });

    it('lists every page of nodes, and reads them again', async () => {
        const { api, state } = fakeApi([sfu, turn, fresh]);
        render(api);
        await expect
            .element(page.getByRole('option', { name: /sfu-2/ }))
            .toBeInTheDocument();
        expect(page.getByRole('option').elements()).toHaveLength(3);
        state.nodes = [{ ...sfu, health: 'down' }];
        await expect
            .element(page.getByRole('option', { name: /sfu-1.*Down/ }), {
                timeout: 8_000,
            })
            .toBeInTheDocument();
        expect(page.getByRole('option').elements()).toHaveLength(1);
    });

    it('adds a node, shows its key once, and sees it come up', async () => {
        const { api, state } = fakeApi([turn]);
        render(api, '?id=new');
        await page.getByRole('textbox', { name: 'Name' }).fill('sfu-2');
        await page
            .getByRole('textbox', { name: 'Address' })
            .fill('wss://sfu-2.example.com');
        await page.getByRole('spinbutton').fill('120');
        await button('Add the node').click();
        await expect
            .element(page.getByRole('textbox', { name: 'Key of the node' }))
            .toHaveValue(KEY);
        expect(api.callsNodesPost).toHaveBeenCalledExactlyOnceWith({
            capacity: 120,
            kind: 'sfu',
            name: 'sfu-2',
            url: 'wss://sfu-2.example.com',
        });
        await expect
            .element(text(/SFU_CONTROL_URL=https:\/\/api\.example\.com/))
            .toBeInTheDocument();
        await expect
            .element(text(/Waiting for the node to connect/))
            .toBeInTheDocument();
        state.nodes = [turn, { ...fresh, health: 'up' }];
        readAgain();
        await expect.element(text('The node is up')).toBeInTheDocument();
        await button('I saved the key').click();
        await expect.element(page.getByRole('dialog')).not.toBeInTheDocument();
        expect(document.documentElement.outerHTML).not.toContain(KEY);
        expect(JSON.stringify({ ...localStorage, ...sessionStorage }))
            .not //
            .toContain(KEY);
    });

    it('says on the name that it is taken', async () => {
        const { api } = fakeApi([sfu]);
        api.callsNodesIdPatch.mockRejectedValue(
            refusal(409, {
                fields: { name: ['another call server has this name'] },
                message: 'Another call server has this name',
                type: 'CallNodeNameUsed',
            }),
        );
        render(api, '?id=sfu-id');
        await page.getByRole('textbox', { name: 'Name' }).fill('turn-1');
        await button('Save').click();
        await expect
            .element(text('another call server has this name'))
            .toBeInTheDocument();
    });

    it('warns before moving a node in use, and keeps what is typed', async () => {
        const { api, state } = fakeApi([sfu]);
        render(api, '?id=sfu-id');
        const address = page.getByRole('textbox', { name: 'Address' });
        await address.fill('wss://other.example.com');
        await expect.element(text('This node is in use')).toBeInTheDocument();
        // Read again meanwhile, its region changed by someone else.
        state.nodes = [{ ...sfu, region: 'de' }];
        readAgain();
        await expect
            .element(page.getByRole('textbox', { name: 'Region' }))
            .toHaveValue('de');
        await expect.element(address).toHaveValue('wss://other.example.com');
        await button('Save').click();
        await vi.waitFor(() =>
            expect(api.callsNodesIdPatch).toHaveBeenCalledExactlyOnceWith(
                'sfu-id',
                { url: 'wss://other.example.com' },
            ),
        );
    });

    it('drains the last SFU with a warning, then deletes it', async () => {
        const { api, state } = fakeApi([sfu, turn]);
        render(api, '?id=sfu-id');
        await button('Drain').click();
        await expect
            .element(text(/No other SFU takes new calls/))
            .toBeInTheDocument();
        await button('Confirm').click();
        await vi.waitFor(() =>
            expect(api.callsNodesIdPatch).toHaveBeenCalledExactlyOnceWith(
                'sfu-id',
                { state: 'draining' },
            ),
        );
        await expect.element(text('2 calls left.')).toBeInTheDocument();
        await expect
            .element(button('Delete this node'))
            .not.toBeInTheDocument();
        state.nodes = state.nodes.map((n) => ({
            ...n,
            calls: n.calls && 0,
            in_use: false,
        }));
        readAgain();
        await expect.element(button('Delete this node')).toBeInTheDocument();
        await button('Delete this node').click();
        await button('Delete').click();
        await vi.waitFor(() =>
            expect(api.callsNodesIdDelete).toHaveBeenCalledExactlyOnceWith(
                'sfu-id',
                undefined,
            ),
        );
        await expect
            .element(page.getByRole('option', { name: /sfu-1/ }))
            .not.toBeInTheDocument();
    });

    it('confirms on its own what deleting a node in use ends', async () => {
        const { api } = fakeApi([{ ...sfu, from_init: true }]);
        api.callsNodesIdDelete.mockRejectedValueOnce(
            refusal(409, {
                data: { calls: 3, devices: 9 },
                message: 'This call server is in use: drain it first',
                type: 'CallNodeInUse',
            }),
        );
        render(api, '?id=sfu-id');
        await button('Delete now, without waiting').click();
        await expect
            .element(text(/listed in INIT_CALLS_NODES/))
            .toBeInTheDocument();
        await button('Delete').click();
        await expect
            .element(
                text(
                    /This ends 3 calls for everyone in them\..*stop it on its host/,
                ),
            )
            .toBeInTheDocument();
        expect(api.callsNodesIdDelete).toHaveBeenLastCalledWith(
            'sfu-id',
            undefined,
        );
        await button('Delete anyway').click();
        await vi.waitFor(() =>
            expect(api.callsNodesIdDelete).toHaveBeenLastCalledWith(
                'sfu-id',
                true,
            ),
        );
    });

    it('says why a TURN node just drained is still in use', async () => {
        const { api, state } = fakeApi([
            {
                ...turn,
                in_use: true,
                state: 'draining',
                state_changed_at: new Date().toISOString(),
            },
        ]);
        state.keys = [keys[0], { ...keys[1], rotatable: false }];
        render(api, '?id=turn-id');
        await expect
            .element(text(/may still be opening their relay/))
            .toBeInTheDocument();
        await button('Delete now, without waiting').click();
        await expect
            .element(text('It still knows the secret'))
            .toBeInTheDocument();
    });

    it('replaces a key, or revokes it at once', async () => {
        const { api, state } = fakeApi([sfu]);
        render(api, '?id=sfu-id');
        await button('Replace the key').click();
        state.nodes = [{ ...sfu, key_pending: true }];
        readAgain();
        await button('Confirm').click();
        expect(api.callsNodesIdKeyPost).toHaveBeenLastCalledWith('sfu-id', {});
        // Up, but still with the previous key.
        await expect
            .element(text(/Waiting for the node to connect/))
            .toBeInTheDocument();
        await button('I saved the key').click();
        await button('Replace and revoke now').click();
        await button('Confirm').click();
        await expect
            .element(text(/The previous key no longer works/))
            .toBeInTheDocument();
        expect(api.callsNodesIdKeyPost).toHaveBeenLastCalledWith('sfu-id', {
            drop_old: true,
        });
    });

    it('shows the embedded SFU read-only, and that it takes calls', async () => {
        const embedded = {
            ...sfu,
            embedded: true,
            id: 'emb',
            name: 'embedded',
        };
        render(
            fakeApi([embedded, { ...sfu, accepts_calls: false }]).api,
            '?id=emb',
        );
        await expect
            .element(text(/the other SFUs aren’t used until/).first())
            .toBeInTheDocument();
        await expect.element(button('Save')).not.toBeInTheDocument();
        await expect.element(button('Drain')).not.toBeInTheDocument();
    });

    it('says that a standalone SFU is not used beside it', async () => {
        const embedded = { ...sfu, embedded: true, id: 'emb' };
        render(
            fakeApi([embedded, { ...sfu, accepts_calls: false }]).api,
            '?id=sfu-id',
        );
        await expect.element(text('This SFU isn’t used')).toBeInTheDocument();
    });

    it('rotates the keys, and says what dropping the old ones cuts', async () => {
        const { api, state } = fakeApi([{ ...sfu, health: 'down' }, turn]);
        state.keys = [
            keys[0],
            {
                ...keys[1],
                rotating: true,
                waiting_nodes: [{ id: 'turn-id', name: 'turn-1' }],
            },
        ];
        render(api, '?view=keys');
        const room = page.getByRole('region', { name: 'Room key' });
        const relay = page.getByRole('region', { name: 'TURN key' });
        await expect
            .element(relay.getByText(/doesn’t have the new key yet: turn-1/))
            .toBeInTheDocument();
        await expect
            .element(relay.getByRole('button', { exact: true, name: 'Rotate' }))
            .toBeDisabled();
        await room.getByRole('button', { exact: true, name: 'Rotate' }).click();
        await button('Confirm').click();
        expect(api.callsKeysKindRotatePost).toHaveBeenLastCalledWith(
            'room',
            {},
        );
        const drop = room.getByRole('button', {
            name: 'Rotate and drop the old keys',
        });
        await drop.click();
        await expect
            .element(text(/Disconnected now: sfu-1\./))
            .toBeInTheDocument();
        await button('Confirm').click();
        expect(api.callsKeysKindRotatePost).toHaveBeenLastCalledWith('room', {
            drop_old: true,
        });
    });

    it('keeps what it knew when a read fails', async () => {
        const { api } = fakeApi([sfu]);
        render(api);
        await expect
            .element(page.getByRole('option', { name: /sfu-1/ }))
            .toBeInTheDocument();
        api.callsNodesGet.mockRejectedValue(new Error('network'));
        readAgain();
        await expect.element(text(/The last read failed/)).toBeInTheDocument();
        await expect
            .element(page.getByRole('option', { name: /sfu-1/ }))
            .toBeInTheDocument();
    });
});
