import {
    installOAuthMock,
    oauthMockGrants,
    parseItemsRange,
} from '@busypeople/lib/mocks/oauth';

import axios, { type AxiosError } from 'axios';
import { describe, expect, it } from 'vitest';

/**
 * An axios instance with the mock; the network answers every request with
 * `serverList` as its list (no settings by default).
 */
function client(plan = true, enabled = true, serverList: unknown[] = []) {
    const store = new Map<string, string>([
        ['busypeople:oauth-mock:mcp-enabled', String(enabled)],
    ]);
    const sent: { data?: unknown; method?: string; url?: string }[] = [];
    const http = axios.create({
        // What reaches the network: the settings only.
        adapter: async (config) => {
            sent.push({
                data: config.data,
                method: config.method,
                url: config.url,
            });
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
    installOAuthMock(http, {
        latency: 0,
        plan,
        storage: {
            getItem: (k) => store.get(k) ?? null,
            setItem: (k, v) => store.set(k, v),
        },
    });
    return { http, sent, store };
}

const status = (err: unknown) => (err as AxiosError).response?.status;

describe('installOAuthMock', () => {
    it('answers a consent request', async () => {
        const { http, sent } = client();
        const res = await http.get('/oauth/requests/demo');
        expect(res.data).toMatchObject({
            available: true,
            scopes: ['mcp:read', 'mcp:write', 'mcp:invite'],
        });
        expect(sent).toHaveLength(0);
    });

    it('tells why MCP is unavailable', async () => {
        expect(
            (await client(false).http.get('/oauth/requests/demo')).data,
        ).toMatchObject({ available: false, unavailable_reason: 'plan' });
        expect(
            (await client(true, false).http.get('/oauth/requests/demo')).data,
        ).toMatchObject({ available: false, unavailable_reason: 'disabled' });
    });

    it('refuses expired and foreign requests', async () => {
        const { http } = client();
        expect(
            status(await http.get('/oauth/requests/expired').catch((e) => e)),
        ).toBe(404);
        expect(
            status(
                await http
                    .get('/oauth/requests/other-workspace')
                    .catch((e) => e),
            ),
        ).toBe(403);
    });

    it('answers a request once, with the approved scopes', async () => {
        const { http } = client();
        const res = await http.post(
            '/oauth/requests/demo',
            JSON.stringify({ approve: true, scopes: ['mcp:read'] }),
        );
        expect(res.data.redirect_url).toContain('code=mock-mcp:read&');
        expect(
            status(
                await http
                    .post(
                        '/oauth/requests/demo',
                        JSON.stringify({ approve: false }),
                    )
                    .catch((e) => e),
            ),
        ).toBe(409);
    });

    it('gives an app’s own scheme as its redirect host', async () => {
        const { http } = client();
        const res = await http.get('/oauth/requests/cursor');
        expect(res.data).toMatchObject({
            redirect_host: 'cursor',
            resource: 'mcp',
        });
        const answer = await http.post(
            '/oauth/requests/cursor',
            JSON.stringify({ approve: false }),
        );
        expect(answer.data.redirect_url).toMatch(/^cursor:\/\//);
    });

    it('refuses scopes without the base one or the one they need, or not asked for', async () => {
        const { http } = client();
        for (const scopes of [
            ['mcp:write'],
            ['mcp:read', 'mcp:admin'],
            ['mcp:read', 'mcp:invite'],
        ]) {
            const err = await http
                .post(
                    '/oauth/requests/demo',
                    JSON.stringify({ approve: true, scopes }),
                )
                .catch((e: AxiosError) => e);
            expect(status(err)).toBe(400);
            expect(
                (err as AxiosError<{ fields: object }>).response?.data.fields,
            ).toHaveProperty('scopes');
        }
    });

    it('refuses to approve while unavailable', async () => {
        const { http } = client(true, false);
        expect(
            status(
                await http
                    .post(
                        '/oauth/requests/demo',
                        JSON.stringify({ approve: true }),
                    )
                    .catch((e) => e),
            ),
        ).toBe(403);
    });

    it('lists and revokes grants', async () => {
        const { http } = client();
        const [first] = oauthMockGrants();
        expect((await http.get('/oauth/grants')).data.list).toHaveLength(4);
        expect((await http.delete(`/oauth/grants/${first.id}`)).status).toBe(
            204,
        );
        expect((await http.get('/oauth/grants')).data.list).toHaveLength(3);
    });

    it('pages a grant’s calls', async () => {
        const { http } = client();
        const [first] = oauthMockGrants();
        const page = await http.get(`/oauth/grants/${first.id}/calls`, {
            headers: { range: 'items=0-49' },
        });
        expect(page.status).toBe(206);
        expect(page.data.list).toHaveLength(50);
        expect(page.headers['content-range']).toBe('items 0-49/120');
        const last = await http.get(`/oauth/grants/${first.id}/calls`, {
            headers: { range: 'items=100-149' },
        });
        expect(last.status).toBe(200);
        expect(last.data.list).toHaveLength(20);
    });

    it('adds and keeps mcp.enabled in the workspace settings', async () => {
        const { http, sent, store } = client(true, false);
        const before = await http.get('/workspaces/settings');
        expect(before.data.list).toContainEqual(
            expect.objectContaining({ key: 'mcp.enabled', value: 'false' }),
        );
        const after = await http.patch(
            '/workspaces/settings',
            JSON.stringify({ settings: { 'mcp.enabled': 'true' } }),
        );
        // Only mcp.enabled: read instead of sent.
        expect(sent.at(-1)?.method).toBe('get');
        expect(store.get('busypeople:oauth-mock:mcp-enabled')).toBe('true');
        expect(after.data.list).toContainEqual(
            expect.objectContaining({ key: 'mcp.enabled', value: 'true' }),
        );
    });

    it('leaves mcp.enabled to a server that knows it', async () => {
        const { http, sent, store } = client(true, false, [
            {
                available: true,
                category: 'mcp',
                key: 'mcp.enabled',
                kind: 'bool',
                value: 'false',
            },
        ]);
        await http.get('/workspaces/settings');
        await http.patch('/workspaces/settings', {
            settings: { 'mcp.enabled': 'true' },
        });
        // Sent as it is, nothing kept here.
        expect(sent.at(-1)?.method).toBe('patch');
        expect(String(sent.at(-1)?.data)).toContain('mcp.enabled');
        expect(store.get('busypeople:oauth-mock:mcp-enabled')).toBe('false');
    });

    it('adds the instance’s mcp category and calls per minute', async () => {
        const { http, sent, store } = client();
        const categories = await http.get('/settings/categories');
        expect(categories.data.list).toContainEqual(
            expect.objectContaining({ key: 'mcp' }),
        );
        const first = await http.get('/settings', {
            headers: { range: 'items=0-49' },
        });
        expect(first.data.list).toContainEqual(
            expect.objectContaining({
                category: 'mcp',
                key: 'mcp.calls_per_minute',
                type: 'uint16',
                value: '60',
            }),
        );
        // Only on the first page.
        const next = await http.get('/settings', {
            headers: { range: 'items=50-99' },
        });
        expect(next.data.list).toHaveLength(0);
        const count = sent.length;
        const saved = await http.patch(
            '/settings/mcp.calls_per_minute',
            JSON.stringify({ value: '120' }),
        );
        expect(saved.data.value).toBe('120');
        expect(store.get('busypeople:oauth-mock:calls-per-minute')).toBe('120');
        const err = await http
            .patch(
                '/settings/mcp.calls_per_minute',
                JSON.stringify({ value: '0' }),
            )
            .catch((e: unknown) => e);
        expect(status(err)).toBe(400);
        // Answered here, never sent.
        expect(sent).toHaveLength(count);
    });
});

describe('parseItemsRange', () => {
    it('reads a range, or takes everything', () => {
        expect(parseItemsRange('items=10-19', 40)).toEqual([10, 19]);
        expect(parseItemsRange(undefined, 40)).toEqual([0, 39]);
    });
});
