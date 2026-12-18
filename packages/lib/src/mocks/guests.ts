/**
 * A fake of the guests' routes (code, session, name, page), for the tests
 * and stories: the app always talks to the server.
 *
 * Links: the tokens of `INVITATIONS`. The code is 123456 (000000: expired;
 * any other: wrong, 5 attempts). `page` and `call` are for the same person:
 * the code is asked once for both. `soon`: a code was just sent; `daily`:
 * too many were today. The page has a newer version after two looks; asking
 * for changes to it takes a note.
 *
 * Event and call routes are left alone.
 */
import {
    GUEST_LINK_HEADER,
    GUEST_SESSION_HEADER,
    type GuestDecision,
    type GuestInvitationKind,
    type IGuestInvitation,
    type IGuestPage,
} from '@busypeople/lib/guests/client';
import type { GuestSessionOutput } from '@busypeople/server/client/api';

import {
    AxiosError,
    AxiosHeaders,
    type AxiosInstance,
    type AxiosResponse,
} from 'axios';

interface IAnswer {
    data?: unknown;
    status: number;
}

const refuse = (
    status: number,
    type: string,
    message: string,
    data?: object,
): IAnswer => ({ data: { data, message, type }, status });

/** An invitation to a page, as its link alone tells it. */
function guestMockInvitation(
    overrides: Partial<IGuestInvitation> = {},
): IGuestInvitation {
    return {
        code: { length: 6, lifetime: 600 },
        email: 'j***@example.com',
        guest: 'guest-acme',
        inviter: 'Ada Martin',
        kind: 'page',
        workspace: 'Acme',
        ...overrides,
    };
}

/** The page and call links the mock knows: the invitation, or why not. */
const INVITATIONS: Record<string, IAnswer | IGuestInvitation> = {
    call: guestMockInvitation({ kind: 'call' }),
    daily: guestMockInvitation(),
    expired: refuse(410, 'GuestInvitationExpired', 'Expired'),
    locked: refuse(403, 'WorkspaceLocked', 'The workspace is locked'),
    off: refuse(403, 'GuestAccessDisabled', 'No guests here'),
    /** The same email in another workspace: another code. */
    other: guestMockInvitation({ guest: 'guest-globex', workspace: 'Globex' }),
    page: guestMockInvitation(),
    revoked: refuse(410, 'GuestInvitationRevoked', 'Revoked'),
    soon: guestMockInvitation(),
};

/** The links no code is sent for: how long to wait, in seconds. */
const WAITS: Record<string, number> = { daily: 14 * 3600, soon: 42 };

const NAMES_KEY = 'busypeople:guest-mock-names';
const CODE = '123456';
const CODE_EXPIRED = '000000';
const ATTEMPTS = 5;

const text = (value: string) => ({ text: value, type: 'text' });
const paragraph = (...content: object[]) => ({ content, type: 'paragraph' });

/** A page holding one of everything a guest sees as a placeholder. */
function guestMockPage(
    version: number,
    approval: IGuestPage['approval'],
): IGuestPage {
    return {
        approval,
        can_approve: true,
        content: {
            content: [
                paragraph(
                    text(
                        version > 1
                            ? 'This version was saved while you were reading. Ask '
                            : 'Please read this contract before our meeting. Ask ',
                    ),
                    { attrs: { kind: 'member' }, type: 'mention' },
                    text(' about '),
                    { attrs: { kind: 'task' }, type: 'mention' },
                    text(' before '),
                    {
                        attrs: { date: '2026-12-24' },
                        type: 'dateMention',
                    },
                    text('.'),
                ),
                {
                    attrs: { level: 2 },
                    content: [text('Terms')],
                    type: 'heading',
                },
                {
                    content: [
                        {
                            attrs: { checked: true },
                            content: [paragraph(text('Draft written'))],
                            type: 'taskItem',
                        },
                        {
                            attrs: { checked: false },
                            content: [paragraph(text('Approved'))],
                            type: 'taskItem',
                        },
                    ],
                    type: 'taskList',
                },
                {
                    attrs: {
                        alt: 'The offices',
                        'busypeople.file': 'image',
                        height: 120,
                        width: 320,
                    },
                    type: 'image',
                },
                {
                    attrs: {
                        'busypeople.file': 'notes',
                        mimeType: 'text/plain',
                        name: 'notes.txt',
                        size: 12,
                    },
                    type: 'attachment',
                },
                // As the server gives them: no attribute at all.
                { type: 'messageQuote' },
                { type: 'eventCard' },
                { type: 'pageLink' },
                { attrs: { kind: 'project.taskList' }, type: 'widget' },
            ],
            type: 'doc',
        },
        name: 'Services contract',
        saved_at: '2026-12-16T09:30:00Z',
        version,
    };
}

const FILES: Record<string, Blob> = {
    image: new Blob(
        [
            '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="120"><rect width="320" height="120" fill="#d97757"/></svg>',
        ],
        { type: 'image/svg+xml' },
    ),
    notes: new Blob(['Hello guest.'], { type: 'text/plain' }),
};

/** What the mock keeps its sessions in. */
type MockStorage = Pick<Storage, 'getItem' | 'setItem'>;

function memoryStorage(): MockStorage {
    const items = new Map<string, string>();
    return {
        getItem: (key) => items.get(key) ?? null,
        setItem: (key, value) => void items.set(key, value),
    };
}

/** The routes of the guests' entry: code, session and name. */
function guestMockEntry(storage: MockStorage, resendIn: number) {
    // Every open session: its name by guest, null when not given yet.
    const sessions = () =>
        JSON.parse(storage.getItem(NAMES_KEY) ?? '{}') as Record<
            string,
            null | string
        >;
    const save = (guest: string, name: null | string) =>
        storage.setItem(
            NAMES_KEY,
            JSON.stringify({ ...sessions(), [guest]: name }),
        );
    /** The attempts left on each guest's code. */
    const codes = new Map<string, number>();
    const identity = (guest: string): GuestSessionOutput => ({
        expires_at: new Date(Date.now() + 7 * 86_400_000).toISOString(),
        name: sessions()[guest] ?? null,
    });

    // A newer version is there from the second look.
    let looks = 0;
    let approval: IGuestPage['approval'] = null;
    const page = (
        method: string,
        path: string,
        guest: string,
        session: string,
        kind: GuestInvitationKind,
        body: unknown,
    ): IAnswer => {
        const approving = method === 'put' && path === '/guest/page/approval';
        if ((method !== 'get' && !approving) || kind !== 'page') {
            return refuse(404, 'NotFound', 'No such route');
        }
        if (session !== `session-${guest}` || !sessions()[guest]) {
            return refuse(401, 'GuestSessionInvalid', 'Session over');
        }
        const version = looks > 1 ? 2 : 1;
        if (approving) {
            const read = body as {
                decision?: GuestDecision;
                note?: null | string;
                version: number;
            };
            const decision = read.decision ?? 'approved';
            const note = read.note?.trim() || null;
            if (decision === 'changes_requested' && !note) {
                return {
                    data: {
                        fields: { note: ['tell what should change'] },
                        message: 'Invalid request',
                        type: 'InvalidRequest',
                    },
                    status: 422,
                };
            }
            if (read.version !== version) {
                return refuse(409, 'PageChanged', 'A newer version exists');
            }
            approval = {
                created_at: new Date().toISOString(),
                decision,
                note,
                version,
            };
            return { data: approval, status: 200 };
        }
        if (path === '/guest/page') {
            // Their decision on this version only, as the server gives it.
            const current = approval?.version === version ? approval : null;
            return { data: guestMockPage(version, current), status: 200 };
        }
        if (path === '/guest/page/version') {
            looks += 1;
            return { data: { version: looks > 1 ? 2 : 1 }, status: 200 };
        }
        const file = path.replace('/guest/page/files/', '');
        return Object.hasOwn(FILES, file)
            ? { data: FILES[file], status: 200 }
            : refuse(404, 'NotFound', 'No such file');
    };

    return (
        method: string,
        path: string,
        token: string,
        session: string,
        body: unknown,
    ): IAnswer => {
        const invitation = Object.hasOwn(INVITATIONS, token)
            ? INVITATIONS[token]
            : refuse(404, 'NotFound', 'No such invitation');
        if ('status' in invitation) return invitation;
        const { guest } = invitation;
        switch (`${method} ${path}`) {
            case 'get /guest/invitation':
                return { data: invitation, status: 200 };
            case 'post /guest/code':
                if (Object.hasOwn(WAITS, token)) {
                    return refuse(429, 'RateLimit', 'Too soon', {
                        retry_in: WAITS[token],
                    });
                }
                codes.set(guest, ATTEMPTS);
                return { data: { resend_in: resendIn }, status: 200 };
            case 'post /guest/session': {
                // None known: sent before the page was reloaded.
                const left = codes.get(guest) ?? ATTEMPTS;
                const { code } = body as { code: string };
                if (code === CODE_EXPIRED) {
                    return refuse(401, 'GuestCodeExpired', 'Expired');
                }
                if (left === 0) {
                    return refuse(429, 'GuestCodeTooManyAttempts', 'No more');
                }
                if (code !== CODE) {
                    codes.set(guest, left - 1);
                    return refuse(401, 'GuestCodeInvalid', 'Wrong code', {
                        attempts_left: left - 1,
                    });
                }
                codes.delete(guest);
                save(guest, sessions()[guest] ?? null);
                return {
                    data: { ...identity(guest), token: `session-${guest}` },
                    status: 200,
                };
            }
            case 'get /guest/session':
            case 'patch /guest/session':
                if (
                    session !== `session-${guest}` ||
                    !Object.hasOwn(sessions(), guest)
                ) {
                    return refuse(401, 'GuestSessionInvalid', 'Session over');
                }
                if (method === 'patch') {
                    save(guest, (body as { name: string }).name);
                }
                return { data: identity(guest), status: 200 };
            default:
                return page(
                    method,
                    path,
                    guest,
                    session,
                    invitation.kind,
                    body,
                );
        }
    };
}

/** Answers the guests' routes from fixtures, on their axios instance. */
export function installGuestMock(
    http: AxiosInstance,
    {
        latency = 300,
        resendIn = 30,
        storage = typeof window === 'undefined'
            ? memoryStorage()
            : localStorage,
    }: { latency?: number; resendIn?: number; storage?: MockStorage } = {},
): void {
    const entry = guestMockEntry(storage, resendIn);
    http.interceptors.request.use((config) => {
        const { pathname } = new URL(config.url ?? '/', 'http://mock');
        // Served: left to the server.
        if (/^\/guest\/(call|event)/.test(pathname)) return config;
        const method = (config.method ?? 'get').toLowerCase();
        const token = String(config.headers.get(GUEST_LINK_HEADER) ?? '');
        const session = String(config.headers.get(GUEST_SESSION_HEADER) ?? '');
        const body: unknown =
            typeof config.data === 'string'
                ? JSON.parse(config.data)
                : config.data;
        const { data, status } = entry(method, pathname, token, session, body);
        config.adapter = async () => {
            const response: AxiosResponse = {
                config,
                data,
                headers: new AxiosHeaders(),
                status,
                statusText: String(status),
            };
            await new Promise((resolve) => setTimeout(resolve, latency));
            if (status >= 400) {
                throw new AxiosError(
                    `Request failed with status code ${status}`,
                    AxiosError.ERR_BAD_REQUEST,
                    config,
                    undefined,
                    response,
                );
            }
            return response;
        };
        return config;
    });
}
