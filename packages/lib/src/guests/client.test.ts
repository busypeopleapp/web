import {
    guestAttemptsLeft,
    guestFailure,
    guestNoteError,
    guestRetryIn,
    GuestsClient,
    isFinalGuestFailure,
} from '@busypeople/lib/guests/client';
import { installGuestMock } from '@busypeople/lib/mocks/guests';

import axios, { AxiosHeaders, type InternalAxiosRequestConfig } from 'axios';
import { describe, expect, it } from 'vitest';

// A client on the fake server, and the requests it sent.
const start = () => {
    const http = axios.create();
    const sent: InternalAxiosRequestConfig[] = [];
    http.interceptors.request.use((config) => {
        sent.push(config);
        return config;
    });
    installGuestMock(http, { latency: 0 });
    const client = new GuestsClient({
        client: 'web/1.2.3',
        http,
        locale: () => 'fr_FR',
        serverURL: 'https://api.example.com/',
    });
    return { client, http, sent };
};

const failureOf = async (request: Promise<unknown>) =>
    request.then(
        () => null,
        (err: unknown) => guestFailure(err),
    );

describe('GuestsClient', () => {
    // The server's answers, which the mock leaves alone.
    const served = (status: number, data: unknown) => {
        const started = start();
        started.http.defaults.adapter = async (config) => {
            const response = {
                config,
                data,
                headers: {},
                status,
                statusText: '',
            };
            if (status < 400) return response;
            throw new axios.AxiosError('x', '', config, null, response);
        };
        return started;
    };

    it('sends the token in its own header only', async () => {
        const { client, sent } = served(200, { revision: 3 });
        const { revision } = await client.getEvent('demo');
        await client.answerEvent('demo', {
            answer: 'accepted',
            comment: '',
            revision,
        });
        expect(sent.map(({ method, url }) => [method, url])).toEqual([
            ['get', 'https://api.example.com/guest/event'],
            ['put', 'https://api.example.com/guest/event/answer'],
        ]);
        expect(JSON.parse(String(sent[1].data))).toEqual({
            answer: 'accepted',
            comment: '',
            revision: 3,
        });
        for (const { headers } of sent) {
            const all = AxiosHeaders.from(headers);
            expect(all.get('x-busypeople-guest-link')).toBe('demo');
            expect(all.get('x-busypeople-locale')).toBe('fr_FR');
            expect(all.get('x-busypeople-client')).toBe('web/1.2.3');
            expect(all.has('authorization')).toBe(false);
        }
    });

    it('never reads the same address twice', async () => {
        const addresses: string[] = [];
        const http = axios.create({
            adapter: async (config) => {
                expect(config.method).toBe('get');
                addresses.push(axios.getUri(config));
                return {
                    config,
                    data: { list: [] },
                    headers: {},
                    status: 200,
                    statusText: '',
                };
            },
        });
        const client = new GuestsClient({
            http,
            locale: () => 'fr_FR',
            serverURL: 'https://api.example.com',
        });
        const read = async () => {
            await client.downloadPageFile('link', 'mine', 'file');
            await client.getBotConsents('link', 'mine');
            await client.getCall('link', 'mine');
            await client.getEvent('link');
            await client.getInvitation('link');
            await client.getPage('link', 'mine');
            await client.getPageVersion('link', 'mine');
            await client.readSession('link', 'mine');
        };
        await read();
        await read();
        expect(addresses).toHaveLength(16);
        expect(new Set(addresses).size).toBe(16);
        // The link's secret stays out of them.
        expect(addresses.join()).not.toMatch(/link|mine/);
    });

    it('joins and leaves a call with a device', async () => {
        const { client, sent } = served(200, {});
        await client.getCall('link', 'mine');
        await client.joinCall('link', 'mine', 'tab-1');
        await client.leaveCall('link', 'mine', 'tab-1');
        expect(sent.map(({ method, url }) => [method, url])).toEqual([
            ['get', 'https://api.example.com/guest/call'],
            ['post', 'https://api.example.com/guest/call/join'],
            ['post', 'https://api.example.com/guest/call/leave'],
        ]);
        expect(JSON.parse(String(sent[1].data))).toEqual({ device: 'tab-1' });
        for (const { headers } of sent) {
            const all = AxiosHeaders.from(headers);
            expect(all.get('x-busypeople-guest-link')).toBe('link');
            expect(all.get('x-busypeople-guest-session')).toBe('mine');
            expect(all.has('authorization')).toBe(false);
        }
        for (const [status, type, why, final] of [
            [409, 'EventCallNotOpen', 'call_early', false],
            [409, 'GuestCallFull', 'call_full', false],
            [409, 'GuestCallWaiting', 'call_waiting', false],
            [410, 'GuestCallEnded', 'call_ended', true],
        ] as const) {
            const refused = served(status, { message: '', type }).client;
            expect(await failureOf(refused.joinCall('l', 's', 'd'))).toBe(why);
            expect(isFinalGuestFailure(why)).toBe(final);
        }
    });

    it('tells why an event is not read or answered', async () => {
        for (const [status, type, why, final] of [
            [404, 'GuestLinkInvalid', 'invalid_link', true],
            [403, 'GuestLinkUnavailable', 'unavailable', true],
            [409, 'EventChanged', 'changed', false],
            [409, 'EventClosed', 'closed', false],
            [429, 'RateLimit', 'too_many', false],
        ] as const) {
            const { client } = served(status, { message: '', type });
            expect(await failureOf(client.getEvent('demo'))).toBe(why);
            expect(isFinalGuestFailure(why)).toBe(final);
        }
    });
});

describe('the guest entry', () => {
    it('opens a session with the code, then keeps the name', async () => {
        const { client, sent } = start();
        const { code, guest } = await client.getInvitation('page');
        expect(code.length).toBe(6);
        await client.sendCode('page');
        const session = await client.openSession('page', '123456');
        expect(session.name).toBeNull();
        await client.setName('page', session.token, 'Joe');

        // The same person's other link: the same session.
        expect((await client.getInvitation('call')).guest).toBe(guest);
        expect((await client.readSession('call', session.token)).name).toBe(
            'Joe',
        );
        const { headers, url } = sent.at(-1)!;
        const all = AxiosHeaders.from(headers);
        expect(url).toBe('https://api.example.com/guest/session');
        expect(all.get('x-busypeople-guest-link')).toBe('call');
        expect(all.get('x-busypeople-guest-session')).toBe(session.token);
        expect(all.has('authorization')).toBe(false);
        // In another workspace: not theirs.
        expect(
            await failureOf(client.readSession('other', session.token)),
        ).toBe('session_over');
    });

    it('counts the wrong codes, until another one is sent', async () => {
        const { client } = start();
        await client.sendCode('page');
        for (const left of [4, 3, 2, 1, 0]) {
            const err: unknown = await client
                .openSession('page', '111111')
                .catch((e: unknown) => e);
            expect(guestFailure(err)).toBe('code_wrong');
            expect(guestAttemptsLeft(err)).toBe(left);
        }
        expect(await failureOf(client.openSession('page', '123456'))).toBe(
            'code_used_up',
        );
        await client.sendCode('page');
        expect(await failureOf(client.openSession('page', '000000'))).toBe(
            'code_expired',
        );
        expect(
            await failureOf(client.openSession('page', '123456')),
        ).toBeNull();
        expect(guestAttemptsLeft(new Error('x'))).toBeNull();
    });

    it('tells how long to wait for another code', async () => {
        const { client } = start();
        const err: unknown = await client.sendCode('soon').catch((e) => e);
        expect(guestFailure(err)).toBe('too_many');
        expect(guestRetryIn(err)).toBe(42);
        expect(guestRetryIn(new Error('x'))).toBeNull();
    });

    it('takes a code sent before the page was reloaded', async () => {
        const { client } = start();
        const session = await client.openSession('page', '123456');
        expect(session.token).not.toBe('');
    });

    it('reads the page and its files with the session only', async () => {
        const { client, sent } = start();
        expect(await failureOf(client.getPage('page', 'nope'))).toBe(
            'session_over',
        );
        const { token } = await client.openSession('page', '123456');
        await client.setName('page', token, 'Joe');
        const page = await client.getPage('page', token);
        expect(page.version).toBe(1);
        expect(await client.getPageVersion('page', token)).toBe(1);
        expect(await client.getPageVersion('page', token)).toBe(2);
        expect((await client.getPage('page', token)).version).toBe(2);
        const file = await client.downloadPageFile('page', token, 'notes');
        expect(await file.text()).toBe('Hello guest.');
        const all = AxiosHeaders.from(sent.at(-1)!.headers);
        expect(all.get('x-busypeople-guest-session')).toBe(token);
        expect(all.has('authorization')).toBe(false);
        // A call's link reads no page.
        expect(await failureOf(client.getPage('call', token))).toBe(
            'invalid_link',
        );
    });

    it('approves the version read only', async () => {
        const { client } = start();
        const { token } = await client.openSession('page', '123456');
        await client.setName('page', token, 'Joe');
        const approve = (version: number) =>
            client.decidePage('page', token, { note: 'Fine', version });
        expect(await approve(1)).toMatchObject({
            decision: 'approved',
            note: 'Fine',
            version: 1,
        });
        expect((await client.getPage('page', token)).approval?.note).toBe(
            'Fine',
        );
        await client.getPageVersion('page', token);
        await client.getPageVersion('page', token);
        expect(await failureOf(approve(1))).toBe('changed');
        const { approval, version } = await client.getPage('page', token);
        // The decision on this version only.
        expect([approval, version]).toEqual([null, 2]);
    });

    it('asks for changes with a note only', async () => {
        const { client } = start();
        const { token } = await client.openSession('page', '123456');
        await client.setName('page', token, 'Joe');
        for (const note of [undefined, null, '  ']) {
            const err: unknown = await client
                .decidePage('page', token, {
                    decision: 'changes_requested',
                    note,
                    version: 1,
                })
                .catch((e: unknown) => e);
            expect(guestNoteError(err)).toBe('tell what should change');
            expect(guestFailure(err)).toBe('failed');
        }
        expect(guestNoteError(new Error('x'))).toBeNull();
        await client.decidePage('page', token, {
            decision: 'changes_requested',
            note: 'Add the prices',
            version: 1,
        });
        expect((await client.getPage('page', token)).approval).toMatchObject({
            decision: 'changes_requested',
            note: 'Add the prices',
        });
        // Again: replaces both.
        await client.decidePage('page', token, { version: 1 });
        expect((await client.getPage('page', token)).approval).toMatchObject({
            decision: 'approved',
            note: null,
        });
    });

    it('leaves the user agent to the browser', async () => {
        const { client, sent } = start();
        await client.openSession('page', '123456');
        const all = AxiosHeaders.from(sent.at(-1)!.headers);
        expect(all.has('user-agent')).toBe(false);
        expect(all.get('x-busypeople-locale')).toBe('fr_FR');
    });

    it('tells why an invitation no longer opens', async () => {
        const { client } = start();
        for (const [token, why] of [
            ['expired', 'expired'],
            ['revoked', 'revoked'],
            ['off', 'off'],
            ['locked', 'unavailable'],
            ['nope', 'invalid_link'],
        ] as const) {
            expect(await failureOf(client.getInvitation(token))).toBe(why);
            expect(isFinalGuestFailure(why)).toBe(true);
        }
        expect(isFinalGuestFailure('failed')).toBe(false);
        expect(isFinalGuestFailure('code_wrong')).toBe(false);
    });
});

describe('guestFailure', () => {
    it('tells the failures apart', () => {
        expect(guestFailure(new Error('Network Error'))).toBe('failed');
        const answered = (status: number) =>
            guestFailure(
                Object.assign(new axios.AxiosError('x'), {
                    response: { data: null, status },
                }),
            );
        expect(answered(410)).toBe('invalid_link');
        expect(answered(429)).toBe('too_many');
        expect(answered(500)).toBe('failed');
    });
});
