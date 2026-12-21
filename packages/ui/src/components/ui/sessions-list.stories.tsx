import {
    MOCK_REQUEST_OPTIONS,
    mfaRefusal,
    mockCredential,
    stubCredentials,
} from '@busypeople/lib/mocks/mfa';
import type { IRealtimeFrame } from '@busypeople/lib/realtime/client';
import type {
    SessionsApi,
    UsersApi,
    UsersUserSessionOutput,
} from '@busypeople/server/client/api';
import { SessionsList } from '@busypeople/ui/components/sessions-list';
import APIContext from '@busypeople/ui/hooks/api/context';
import apiDefault from '@busypeople/ui/hooks/api/default';
import RealtimeContext from '@busypeople/ui/hooks/realtime/context';
import realtimeDefault from '@busypeople/ui/hooks/realtime/default';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';

const users = {
    // Read by the dialog confirming it is the user: a security key.
    usersMeIdentitiesGet: fn(),
    usersMeMfaGet: fn(),
    usersMeSessionsDelete: fn(),
    usersMeSessionsGet: fn(),
    usersMeSessionsSessionIdDelete: fn(),
};
const sessions = {
    sessionsPatch: fn(),
    sessionsReauthOptionsPost: fn(),
    sessionsReauthPost: fn(),
};
const get = fn();

const listeners = new Set<(frame: IRealtimeFrame) => void>();
const send = (frame: IRealtimeFrame) => {
    for (const listener of listeners) listener(frame);
};

const ago = (minutes: number) =>
    new Date(Date.now() - minutes * 60_000).toISOString();

const session = (
    changes: Partial<UsersUserSessionOutput>,
): UsersUserSessionOutput => ({
    browser: 'Firefox',
    client: { kind: 'web', name: 'Web browser', version: '1.2.3' },
    created: '2026-12-01T09:00:00Z',
    current: false,
    device_name: null,
    expires_at: '2027-01-11T10:12:00Z',
    id: 's0',
    ip: '203.0.113.4',
    last_used_at: ago(5),
    location: { city: 'Paris', country: 'FR', region: 'Île-de-France' },
    method: 'password',
    method_name: null,
    name: null,
    os: 'macOS',
    workspace: { id: 'w1', name: 'Acme', slug: 'acme' },
    ...changes,
});

// In the server's order: the current one first, then by last use.
const LIST = [
    session({ current: true, id: 'here', last_used_at: ago(1) }),
    session({
        browser: null,
        client: { kind: 'desktop', name: 'Desktop app', version: '1.4.2' },
        id: 'desktop',
        last_used_at: ago(120),
        location: { city: null, country: 'DE', region: null },
        method: 'google',
        method_name: 'Google',
        os: 'Windows',
        workspace: { id: 'w2', name: 'Globex', slug: 'globex' },
    }),
    session({
        browser: null,
        client: {
            kind: 'watch' as 'unknown',
            name: 'Watch app',
            version: null,
        },
        id: 'later',
        ip: null,
        last_used_at: ago(60 * 24 * 3),
        location: null,
        os: null,
        workspace: null,
    }),
];

const answer = (data: unknown) => Promise.resolve({ data, status: 200 });

/**
 * A page of `all` for a `Range` (`items=0-19`), as the server answers it:
 * `200` when everything fits on the first page, else `206` with its
 * `Content-Range`; `416` past the end.
 */
function page(all: UsersUserSessionOutput[], range = 'items=0-19') {
    const [first, last] = range
        .replace('items=', '')
        .split('-')
        .map(Number) as [number, number];
    if (first >= all.length) {
        return Promise.reject(mfaRefusal('RangeNotSatisfiable', 416));
    }
    const list = all.slice(first, last + 1);
    if (first === 0 && list.length === all.length) {
        return Promise.resolve({ data: { list }, headers: {}, status: 200 });
    }
    const end = first + list.length - 1;
    return Promise.resolve({
        data: { list },
        headers: { 'content-range': `items=${first}-${end}/${all.length}` },
        status: 206,
    });
}

/** The current session and 24 others: two pages. */
const MANY = [
    LIST[0]!,
    ...Array.from({ length: 24 }, (_, i) =>
        session({
            id: `other-${i + 1}`,
            last_used_at: ago(10 + i),
            os: `Device ${i + 1}`,
        }),
    ),
];

const meta: Meta<typeof SessionsList> = {
    beforeEach: () => {
        for (const mock of [
            ...Object.values(users),
            ...Object.values(sessions),
        ]) {
            mock.mockReset();
        }
        users.usersMeSessionsGet.mockImplementation((range?: string) =>
            page(LIST, range),
        );
        users.usersMeMfaGet.mockImplementation(() =>
            answer({ factors: [{ id: 'f1', kind: 'webauthn' }] }),
        );
        users.usersMeIdentitiesGet.mockImplementation(() =>
            answer({ list: [] }),
        );
        users.usersMeSessionsSessionIdDelete.mockImplementation(() =>
            answer(null),
        );
        users.usersMeSessionsDelete.mockImplementation(() =>
            answer({ ended: 2 }),
        );
        sessions.sessionsReauthOptionsPost.mockImplementation(() =>
            answer({
                ceremony: 'r1',
                expires: '2030-01-01T00:00:00Z',
                options: MOCK_REQUEST_OPTIONS,
            }),
        );
        sessions.sessionsReauthPost.mockImplementation(() => answer({}));
        sessions.sessionsPatch.mockImplementation(() => answer({}));
        get.mockReset();
        get.mockResolvedValue(mockCredential('assertion'));
        return stubCredentials({ create: fn(), get });
    },
    component: SessionsList,
    decorators: [
        (Story) => (
            <APIContext.Provider
                value={{
                    ...apiDefault,
                    ready: true,
                    sessions: sessions as unknown as SessionsApi,
                    users: users as unknown as UsersApi,
                }}
            >
                <RealtimeContext.Provider
                    value={{
                        ...realtimeDefault,
                        subscribe: (listener) => {
                            listeners.add(listener);
                            return () => listeners.delete(listener);
                        },
                    }}
                >
                    <div style={{ maxWidth: 640 }}>
                        <Story />
                    </div>
                </RealtimeContext.Provider>
            </APIContext.Provider>
        ),
    ],
    title: 'UI/SessionsList',
};

export default meta;
type Story = StoryObj<typeof SessionsList>;

/**
 * The current session first and marked; each one's device, workspace,
 * place, IP and sign-in method; an app the web doesn't know yet, outside
 * any workspace, from nowhere known.
 */
export const Lists: Story = {
    play: async ({ canvas }) => {
        const list = within(
            await canvas.findByRole('list', { name: 'Sessions' }),
        );
        const rows = list.getAllByRole('listitem');
        await expect(rows).toHaveLength(3);

        const [here, desktop, later] = rows.map((row) => within(row));
        await expect(here!.getByText('Firefox on macOS')).toBeVisible();
        await expect(here!.getByText('This session')).toBeVisible();
        await expect(
            here!.getByText(
                'Acme · Paris, Île-de-France, France · 203.0.113.4 · Password',
            ),
        ).toBeVisible();
        await expect(here!.getByText('Active now')).toBeVisible();
        // This one is renamed, never signed out from here.
        await expect(
            here!.getByRole('button', { name: 'Rename' }),
        ).toBeVisible();
        await expect(
            here!.queryByRole('button', { name: 'Sign out' }),
        ).toBeNull();

        await expect(
            desktop!.getByText('Desktop app 1.4.2 on Windows'),
        ).toBeVisible();
        await expect(
            desktop!.getByText('Globex · Germany · 203.0.113.4 · Google'),
        ).toBeVisible();
        await expect(
            desktop!.getByRole('button', { name: 'Sign out' }),
        ).toBeVisible();

        await expect(later!.getByText('Unknown device')).toBeVisible();
        await expect(
            later!.getByText(
                'Outside any workspace · Unknown location · Password',
            ),
        ).toBeVisible();

        await expect(
            canvas.getByRole('button', { name: 'Sign out all other sessions' }),
        ).toBeVisible();
    },
};

/** One session signed out, once confirmed; the list read again. */
export const SignsOutOne: Story = {
    play: async ({ canvas, canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        const list = within(
            await canvas.findByRole('list', { name: 'Sessions' }),
        );
        const desktop = within(list.getAllByRole('listitem')[1]!);
        await userEvent.click(
            desktop.getByRole('button', { name: 'Sign out' }),
        );
        const confirm = await body.findByText(
            'Sign out "Desktop app 1.4.2 on Windows"?',
        );
        await waitFor(() => expect(confirm).toBeVisible());
        await userEvent.click(body.getByRole('button', { name: 'Confirm' }));
        await waitFor(() =>
            expect(users.usersMeSessionsSessionIdDelete).toHaveBeenCalledWith(
                'desktop',
            ),
        );
        await waitFor(() =>
            expect(users.usersMeSessionsGet).toHaveBeenCalledTimes(2),
        );
    },
};

/**
 * All the others signed out: not a recent sign-in, the user confirms it
 * is them first, then it goes on.
 */
export const SignsOutTheOthersAfterConfirmingItIsThem: Story = {
    play: async ({ canvas, canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        users.usersMeSessionsDelete.mockRejectedValueOnce(
            mfaRefusal('RecentAuthRequired', 403),
        );
        await userEvent.click(
            await canvas.findByRole('button', {
                name: 'Sign out all other sessions',
            }),
        );
        const confirm = await body.findByText(
            'The 2 other devices will have to sign in again. This one stays signed in.',
        );
        await waitFor(() => expect(confirm).toBeVisible());
        await userEvent.click(body.getByRole('button', { name: 'Confirm' }));
        const reauth = within(
            await body.findByRole('dialog', { name: 'Confirm it is you' }),
        );
        await userEvent.click(
            await reauth.findByRole('button', {
                name: 'Use your security key',
            }),
        );
        await waitFor(() =>
            expect(users.usersMeSessionsDelete).toHaveBeenCalledTimes(2),
        );
        // Read again: only this session left.
        await waitFor(() =>
            expect(users.usersMeSessionsGet).toHaveBeenCalledTimes(2),
        );
    },
};

/** A session started or ended elsewhere: the list is read again. */
export const FollowsChangesElsewhere: Story = {
    play: async ({ canvas }) => {
        await canvas.findByRole('list', { name: 'Sessions' });
        users.usersMeSessionsGet.mockImplementation((range?: string) =>
            page([LIST[0]!], range),
        );
        send({ type: 'sessions.changed' });
        await waitFor(() =>
            expect(canvas.getAllByRole('listitem')).toHaveLength(1),
        );
        // Alone: nothing else to sign out.
        await expect(
            canvas.queryByRole('button', {
                name: 'Sign out all other sessions',
            }),
        ).toBeNull();
    },
};

/**
 * More than a page: the next one loads once scrolled to the end, and the
 * count of the others comes from the total.
 */
export const LoadsTheNextPage: Story = {
    beforeEach: () => {
        users.usersMeSessionsGet.mockImplementation((range?: string) =>
            page(MANY, range),
        );
    },
    play: async ({ canvas, canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        await canvas.findByRole('list', { name: 'Sessions' });
        canvas.getAllByRole('listitem').at(-1)!.scrollIntoView();
        await waitFor(() =>
            expect(canvas.getAllByRole('listitem')).toHaveLength(25),
        );
        await expect(users.usersMeSessionsGet.mock.calls).toEqual([
            ['items=0-19'],
            ['items=20-39'],
        ]);
        // The current one first, as the server put it.
        await expect(
            within(canvas.getAllByRole('listitem')[0]!).getByText(
                'This session',
            ),
        ).toBeVisible();

        await userEvent.click(
            canvas.getByRole('button', { name: 'Sign out all other sessions' }),
        );
        const confirm = await body.findByText(
            'The 24 other devices will have to sign in again. This one stays signed in.',
        );
        await waitFor(() => expect(confirm).toBeVisible());
    },
};

/**
 * Sessions ended while paging: the next page is past the end (`416`), the
 * list is read again from its first page.
 */
export const StartsOverPastTheEnd: Story = {
    beforeEach: () => {
        let ended = false;
        users.usersMeSessionsGet.mockImplementation((range?: string) =>
            // Once the first page is read, 20 of them end.
            page(ended ? MANY.slice(0, 5) : MANY, range).finally(() => {
                ended = true;
            }),
        );
    },
    play: async ({ canvas }) => {
        await canvas.findByRole('list', { name: 'Sessions' });
        canvas.getAllByRole('listitem').at(-1)!.scrollIntoView();
        await waitFor(() =>
            expect(canvas.getAllByRole('listitem')).toHaveLength(5),
        );
        await expect(users.usersMeSessionsGet.mock.calls).toEqual([
            ['items=0-19'],
            ['items=20-39'],
            ['items=0-19'],
        ]);
        await expect(
            canvas.queryByText('More sessions could not be loaded.'),
        ).toBeNull();
    },
};

/** A named session: the name as its title, what signed in below it. */
export const ShowsTheName: Story = {
    beforeEach: () => {
        users.usersMeSessionsGet.mockImplementation((range?: string) =>
            page(
                [
                    LIST[0]!,
                    session({ id: 'named', name: 'Work laptop', os: 'Linux' }),
                ],
                range,
            ),
        );
    },
    play: async ({ canvas, canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        await canvas.findByRole('list', { name: 'Sessions' });
        const named = within(canvas.getAllByRole('listitem')[1]!);
        await expect(named.getByText('Work laptop')).toBeVisible();
        await expect(named.getByText('Firefox on Linux')).toBeVisible();

        await userEvent.click(named.getByRole('button', { name: 'Sign out' }));
        const confirm = await body.findByText('Sign out "Work laptop"?');
        await waitFor(() => expect(confirm).toBeVisible());
    },
};

/**
 * The current session renamed in place: saved on Enter, trimmed; the list
 * read again.
 */
export const RenamesThisSession: Story = {
    play: async ({ canvas }) => {
        await canvas.findByRole('list', { name: 'Sessions' });
        await userEvent.click(canvas.getByRole('button', { name: 'Rename' }));
        const input = canvas.getByRole('textbox', { name: 'Session name' });
        await expect(input).toHaveFocus();
        await expect(input).toHaveAttribute('maxlength', '64');
        await userEvent.type(input, '  Work laptop  {Enter}');
        await waitFor(() =>
            expect(sessions.sessionsPatch).toHaveBeenCalledWith({
                name: 'Work laptop',
            }),
        );
        await waitFor(() =>
            expect(users.usersMeSessionsGet).toHaveBeenCalledTimes(2),
        );
        await expect(
            canvas.queryByRole('textbox', { name: 'Session name' }),
        ).toBeNull();
    },
};

/** A name cleared (an empty field): sent empty, which removes it. */
export const ClearsTheName: Story = {
    beforeEach: () => {
        users.usersMeSessionsGet.mockImplementation((range?: string) =>
            page([{ ...LIST[0]!, name: 'Work laptop' }], range),
        );
    },
    play: async ({ canvas }) => {
        await canvas.findByText('Work laptop');
        await userEvent.click(canvas.getByRole('button', { name: 'Rename' }));
        const input = canvas.getByRole('textbox', { name: 'Session name' });
        await expect(input).toHaveValue('Work laptop');
        await userEvent.clear(input);
        await userEvent.keyboard('{Enter}');
        await waitFor(() =>
            expect(sessions.sessionsPatch).toHaveBeenCalledWith({ name: '' }),
        );
    },
};

/** Escape gives the edit up: nothing sent. */
export const CancelsARename: Story = {
    play: async ({ canvas }) => {
        await canvas.findByRole('list', { name: 'Sessions' });
        await userEvent.click(canvas.getByRole('button', { name: 'Rename' }));
        await userEvent.type(
            canvas.getByRole('textbox', { name: 'Session name' }),
            'Nope{Escape}',
        );
        await expect(
            canvas.queryByRole('textbox', { name: 'Session name' }),
        ).toBeNull();
        await expect(canvas.getByText('Firefox on macOS')).toBeVisible();
        await expect(sessions.sessionsPatch).not.toHaveBeenCalled();
    },
};

/** A session of the desktop app 1.4.2 on macOS. */
const desktop = (changes: Partial<UsersUserSessionOutput>) =>
    session({
        browser: null,
        client: { kind: 'desktop', name: 'Desktop app', version: '1.4.2' },
        ...changes,
    });

const DEVICE = 'Desktop app 1.4.2 on macOS';
const MACBOOK = "Ada's MacBook Pro";

/** Sessions listed: the current one, then `others`. */
const listing = (others: UsersUserSessionOutput[]) => () => {
    users.usersMeSessionsGet.mockImplementation((range?: string) =>
        page([LIST[0]!, ...others], range),
    );
};

/** A row's title and the line under it (null: none). */
const lines = (row: HTMLElement) => ({
    title:
        row.querySelector('[data-slot="session-title"]')?.textContent ?? null,
    under:
        row.querySelector('[data-slot="session-device"]')?.textContent ?? null,
});

/** The rows of the list, once shown. */
async function rows(canvas: ReturnType<typeof within>) {
    const list = await canvas.findByRole('list', { name: 'Sessions' });
    return within(list).getAllByRole('listitem');
}

/**
 * A desktop session the user didn't name: its device's name as its
 * title, what signed in under it.
 */
export const ShowsTheDeviceName: Story = {
    beforeEach: listing([desktop({ device_name: MACBOOK, id: 'mac' })]),
    play: async ({ canvas, canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        const mac = (await rows(canvas))[1]!;
        await expect(lines(mac)).toEqual({ title: MACBOOK, under: DEVICE });
        await expect(within(mac).getByText(MACBOOK)).toBeVisible();

        await userEvent.click(
            within(mac).getByRole('button', { name: 'Sign out' }),
        );
        const confirm = await body.findByText(`Sign out "${MACBOOK}"?`);
        await waitFor(() => expect(confirm).toBeVisible());
    },
};

/**
 * The title and the line under it, with or without a name and a device's
 * name: the session's name first, then the device's name, then what
 * signed in; never the same thing twice.
 */
export const NamesEachCase: Story = {
    beforeEach: listing([
        desktop({ device_name: MACBOOK, id: 'both', name: 'Work' }),
        desktop({ device_name: MACBOOK, id: 'device' }),
        desktop({ id: 'name', name: 'Work' }),
        desktop({ id: 'none' }),
    ]),
    play: async ({ canvas }) => {
        const [, both, device, name, none] = await rows(canvas);
        await expect(lines(both!)).toEqual({
            title: 'Work',
            under: `${DEVICE} · ${MACBOOK}`,
        });
        await expect(lines(device!)).toEqual({
            title: MACBOOK,
            under: DEVICE,
        });
        await expect(lines(name!)).toEqual({ title: 'Work', under: DEVICE });
        await expect(lines(none!)).toEqual({ title: DEVICE, under: null });
    },
};

/**
 * Two computers on the same system and the same version of the app: told
 * apart by their devices' names.
 */
export const TellsTwoDevicesApart: Story = {
    beforeEach: listing([
        desktop({ device_name: MACBOOK, id: 'mac' }),
        desktop({ device_name: 'Office iMac', id: 'imac' }),
    ]),
    play: async ({ canvas }) => {
        const [, mac, imac] = await rows(canvas);
        await expect(lines(mac!)).toEqual({ title: MACBOOK, under: DEVICE });
        await expect(lines(imac!)).toEqual({
            title: 'Office iMac',
            under: DEVICE,
        });
    },
};

/** An older server sends no device's name: as when there is none. */
export const WithoutTheDeviceNameField: Story = {
    beforeEach: () => {
        // As an older server answers: no device_name at all.
        const older = (changes: Partial<UsersUserSessionOutput>) => {
            const found: Partial<UsersUserSessionOutput> = desktop(changes);
            delete found.device_name;
            return found as UsersUserSessionOutput;
        };
        listing([
            older({ id: 'older' }),
            older({ id: 'named', name: 'Work' }),
        ])();
    },
    play: async ({ canvas }) => {
        const [, older, named] = await rows(canvas);
        await expect(lines(older!)).toEqual({ title: DEVICE, under: null });
        await expect(lines(named!)).toEqual({ title: 'Work', under: DEVICE });
    },
};

/**
 * The current session renamed: the new name becomes its title, its
 * device's name moves under it, beside what signed in.
 */
export const KeepsTheDeviceNameAfterARename: Story = {
    beforeEach: () => {
        let renamed = false;
        sessions.sessionsPatch.mockImplementation(() => {
            renamed = true;
            return answer({});
        });
        users.usersMeSessionsGet.mockImplementation((range?: string) =>
            page(
                [
                    desktop({
                        current: true,
                        device_name: MACBOOK,
                        id: 'here',
                        name: renamed ? 'Work' : null,
                    }),
                ],
                range,
            ),
        );
    },
    play: async ({ canvas }) => {
        const [here] = await rows(canvas);
        await expect(lines(here!)).toEqual({ title: MACBOOK, under: DEVICE });

        await userEvent.click(canvas.getByRole('button', { name: 'Rename' }));
        const input = canvas.getByRole('textbox', { name: 'Session name' });
        // The name only: the device's name isn't one to edit.
        await expect(input).toHaveValue('');
        await userEvent.type(input, 'Work{Enter}');
        await waitFor(() =>
            expect(sessions.sessionsPatch).toHaveBeenCalledWith({
                name: 'Work',
            }),
        );
        await waitFor(() =>
            expect(lines(canvas.getAllByRole('listitem')[0]!)).toEqual({
                title: 'Work',
                under: `${DEVICE} · ${MACBOOK}`,
            }),
        );
    },
};
