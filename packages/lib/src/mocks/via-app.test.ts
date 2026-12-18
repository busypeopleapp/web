import {
    installViaAppMock,
    markViaApp,
    VIA_APP_MOCK_APPS,
    viaAppMockFor,
} from '@busypeople/lib/mocks/via-app';

import axios from 'axios';
import { describe, expect, it } from 'vitest';

/** Ids the mock marks with Claude, with the gone app, and not at all. */
function idsFor() {
    const find = (want: null | string) => {
        for (let i = 0; i < 1000; i++) {
            const id = `id-${i}`;
            if ((viaAppMockFor(id)?.name ?? null) === want) return id;
        }
        throw new Error('none');
    };
    return { claude: find('Claude'), gone: find('Old app'), none: find(null) };
}

describe('markViaApp', () => {
    const ids = idsFor();

    it('marks tasks, created and updated, the same on every read', () => {
        const data = {
            list: [
                { id: ids.claude, number: 1 },
                { id: ids.none, number: 2 },
            ],
        };
        markViaApp('/projects/p1/tasks', data);
        expect(data.list[0]).toMatchObject({
            created_via_app: VIA_APP_MOCK_APPS.claude,
            updated_via_app: VIA_APP_MOCK_APPS.claude,
        });
        expect(data.list[1]).toMatchObject({ created_via_app: null });
        const mine = { list: [{ id: ids.gone, number: 3 }] };
        markViaApp('/projects/tasks/mine', mine);
        expect(mine.list[0]).toMatchObject({
            created_via_app: { id: null, logo_uri: null, name: 'Old app' },
        });
    });

    it('keeps what the server sent', () => {
        const task = { created_via_app: null, id: ids.claude, number: 1 };
        markViaApp('/projects/p1/tasks/t1', task);
        expect(task.created_via_app).toBeNull();
    });

    it('never marks encrypted messages', () => {
        const data = {
            list: [
                { ciphertext: 'x', id: ids.claude, seq: 1 },
                { id: ids.claude, seq: 2 },
            ],
        };
        markViaApp('/chats/c1/messages', data);
        expect(data.list[0]).toMatchObject({ via_app: null });
        expect(data.list[1]).toMatchObject({
            via_app: VIA_APP_MOCK_APPS.claude,
        });
    });

    it('marks activities, versions, revisions, pages and events', () => {
        const one = () => ({ list: [{ id: ids.claude }] });
        for (const [path, field] of [
            ['/projects/p1/activities', 'via_app'],
            ['/documents/d1/versions', 'via_app'],
            ['/documents/d1/blocks/b1/history', 'via_app'],
            ['/documents', 'updated_via_app'],
            ['/calendars/events/e1', 'created_via_app'],
        ] as const) {
            const data = one();
            markViaApp(path, data);
            expect(data.list[0]).toHaveProperty(
                field,
                VIA_APP_MOCK_APPS.claude,
            );
        }
        const occurrences = { list: [{ details: { id: ids.claude } }] };
        markViaApp('/calendars/k1/events', occurrences);
        expect(occurrences.list[0].details).toHaveProperty(
            'created_via_app',
            VIA_APP_MOCK_APPS.claude,
        );
    });
});

describe('installViaAppMock', () => {
    function client(serverList: unknown[] = []) {
        const store = new Map<string, string>();
        const sent: { data?: unknown; method?: string }[] = [];
        const http = axios.create({
            adapter: async (config) => {
                sent.push({ data: config.data, method: config.method });
                return {
                    config,
                    data: { categories: [], list: structuredClone(serverList) },
                    headers: {},
                    status: 200,
                    statusText: 'OK',
                };
            },
            baseURL: 'https://api.example.com',
        });
        installViaAppMock(http, {
            storage: {
                getItem: (k) => store.get(k) ?? null,
                setItem: (k, v) => store.set(k, v),
            },
        });
        return { http, sent, store };
    }

    it('adds the setting, on, and keeps its changes', async () => {
        const { http, sent } = client();
        const before = await http.get('/workspaces/settings');
        expect(before.data.list).toContainEqual(
            expect.objectContaining({
                key: 'mcp.show_ai_content',
                value: 'true',
            }),
        );
        const after = await http.patch('/workspaces/settings', {
            settings: { 'mcp.show_ai_content': 'false' },
        });
        // Only that setting: read instead of sent.
        expect(sent.at(-1)?.method).toBe('get');
        expect(after.data.list).toContainEqual(
            expect.objectContaining({
                key: 'mcp.show_ai_content',
                value: 'false',
            }),
        );
    });

    it('leaves the setting to a server that has it', async () => {
        const { http, sent } = client([
            { key: 'mcp.show_ai_content', kind: 'bool', value: 'true' },
        ]);
        await http.get('/workspaces/settings');
        await http.patch('/workspaces/settings', {
            settings: { 'mcp.show_ai_content': 'false' },
        });
        expect(sent.at(-1)?.method).toBe('patch');
    });
});
