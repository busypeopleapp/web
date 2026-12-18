import * as React from 'react';

import { guestFailure, GuestsClient } from '@busypeople/lib/guests/client';
import { createLoggedAxios } from '@busypeople/lib/http/logged-axios';
import { getLogger } from '@busypeople/lib/logger/get';
import { installGuestMock } from '@busypeople/lib/mocks/guests';
import { GuestPage } from '@busypeople/ui/components/guest-page';
import APIContext, { type IAPIValue } from '@busypeople/ui/hooks/api/context';
import apiDefault from '@busypeople/ui/hooks/api/default';
import GuestsContext from '@busypeople/ui/hooks/guests/context';
import useGuestPage from '@busypeople/ui/hooks/guests/use-page';
import { cn } from '@busypeople/ui/lib/utils';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor } from 'storybook/test';

/** Told of each request to the members' API: there must be none. */
const memberRequest = fn();
/** Told of each request to the guests' API, by path. */
const guestRequest = fn();
const failed = fn();

/** The members' API, each call of which is told, and never answered. */
const MEMBERS_API = Object.fromEntries(
    Object.entries(apiDefault).map(([name, value]) => [
        name,
        typeof value === 'object'
            ? new Proxy(
                  {},
                  {
                      get: (_, method) => () => {
                          memberRequest(`${name}.${String(method)}`);
                          return new Promise(() => undefined);
                      },
                  },
              )
            : value,
    ]),
) as unknown as IAPIValue;

/** Someone already in, reading the mock's page. */
function Reader({ checkEvery }: { checkEvery: number }) {
    const [client] = React.useState(() => {
        const http = createLoggedAxios(getLogger('stories:guests'));
        const server = new Map([
            ['busypeople:guest-mock-names', '{"guest-acme":"Joe"}'],
        ]);
        installGuestMock(http, {
            latency: 0,
            storage: {
                getItem: (k) => server.get(k) ?? null,
                setItem: (k, v) => void server.set(k, v),
            },
        });
        http.interceptors.request.use((config) => {
            guestRequest(new URL(config.url ?? '').pathname);
            return config;
        });
        return new GuestsClient({
            http,
            locale: () => 'en_US',
            serverURL: 'https://api.example.com',
        });
    });
    return (
        <APIContext.Provider value={MEMBERS_API}>
            <GuestsContext.Provider value={client}>
                <div className={cn('max-w-3xl')}>
                    <Page checkEvery={checkEvery} />
                </div>
            </GuestsContext.Provider>
        </APIContext.Provider>
    );
}

function Page({ checkEvery }: { checkEvery: number }) {
    const { decide, files, load, newer, page } = useGuestPage({
        checkEvery,
        fail: failed,
        session: 'session-guest-acme',
        token: 'page',
    });
    if (!page) return <p>Loading</p>;
    return (
        <GuestPage
            files={files}
            newer={newer}
            page={page}
            workspace="Acme"
            onDecide={decide}
            onShowNewer={load}
        />
    );
}

const meta: Meta<typeof Reader> = {
    args: { checkEvery: 60_000 },
    beforeEach: () => {
        memberRequest.mockClear();
        guestRequest.mockClear();
        failed.mockReset();
        failed.mockImplementation((_message: string, err: unknown) => ({
            attemptsLeft: null,
            failure: guestFailure(err),
        }));
    },
    component: Reader,
    title: 'Hooks/Guests/UsePage',
};

export default meta;
type Story = StoryObj<typeof Reader>;

/**
 * The text and the page's own files; the members, tasks, events... are only
 * said to be there, and nothing is asked of the members' API.
 */
export const Reads: Story = {
    play: async ({ canvas }) => {
        await expect(
            await canvas.findByRole('heading', { name: 'Services contract' }),
        ).toBeVisible();
        for (const text of [
            'A member',
            'A chat message, not shown here',
            'An event, not shown here',
            'A link to a page, not shown here',
            'Data of the workspace, not shown here',
        ]) {
            await expect(await canvas.findByText(text)).toBeVisible();
        }
        // The mention; a to-do following a task is a plain one for guests.
        await expect(canvas.getAllByText('A task')).toHaveLength(1);
        // A date, without its reminder: a member's.
        const date = canvas.getByText('Dec 24, 2026');
        await expect(date.closest('button')).toBeNull();
        await expect(
            canvas.queryByRole('img', { name: 'Date with a reminder' }),
        ).toBeNull();
        await expect(
            canvas.queryByRole('button', { name: 'Show as Markdown' }),
        ).toBeNull();

        const image = await canvas.findByRole('img', { name: 'The offices' });
        await waitFor(() =>
            expect(image).toHaveAttribute(
                'src',
                expect.stringMatching(/^blob:/),
            ),
        );
        await expect(canvas.getByText('notes.txt')).toBeVisible();
        await expect(guestRequest.mock.calls.flat().sort()).toEqual([
            '/guest/page',
            '/guest/page/files/image',
        ]);
        await expect(memberRequest).not.toHaveBeenCalled();
    },
};

/** Approved with a note, then changes requested instead, and back. */
export const Approves: Story = {
    play: async ({ canvas }) => {
        await userEvent.type(await canvas.findByLabelText(/Note/), 'All good');
        await userEvent.click(
            canvas.getByRole('button', { name: 'Approve this page' }),
        );
        await expect(
            await canvas.findByText(/^You approved this page on/),
        ).toBeVisible();
        await expect(canvas.getByText('All good')).toBeVisible();

        await userEvent.click(
            canvas.getByRole('button', { name: 'Change my decision' }),
        );
        const note = await canvas.findByLabelText(/Note/);
        await expect(note).toHaveValue('All good');
        await userEvent.clear(note);
        await userEvent.type(note, 'Add the prices');
        await userEvent.click(
            canvas.getByRole('button', { name: 'Request changes' }),
        );
        await expect(
            await canvas.findByText(/^You requested changes on/),
        ).toBeVisible();
        await expect(canvas.getByText('Add the prices')).toBeVisible();
        await expect(canvas.queryByText(/^You approved/)).toBeNull();

        await userEvent.click(
            canvas.getByRole('button', { name: 'Change my decision' }),
        );
        await userEvent.clear(await canvas.findByLabelText(/Note/));
        await userEvent.click(
            canvas.getByRole('button', { name: 'Approve this page' }),
        );
        await expect(
            await canvas.findByText(/^You approved this page on/),
        ).toBeVisible();
        await expect(canvas.queryByText('Add the prices')).toBeNull();
    },
};

/**
 * Approving a version no longer the latest: the new one is shown, to be
 * read and approved again, with the note kept.
 */
export const ApprovesAgain: Story = {
    args: { checkEvery: 100 },
    play: async ({ canvas }) => {
        await userEvent.type(await canvas.findByLabelText(/Note/), 'All good');
        await canvas.findByText('A newer version of this page exists.');
        await userEvent.click(
            canvas.getByRole('button', { name: 'Approve this page' }),
        );
        await expect(
            await canvas.findByText(/changed while you were reading/),
        ).toBeVisible();
        await expect(
            await canvas.findByText(/saved while you were reading/),
        ).toBeVisible();
        await expect(canvas.getByLabelText(/Note/)).toHaveValue('All good');
        await userEvent.click(
            canvas.getByRole('button', { name: 'Approve this page' }),
        );
        await expect(
            await canvas.findByText(/^You approved this page on/),
        ).toBeVisible();
    },
};

/** Decided, then a newer version shown: said, and decided on again. */
export const DecidesAgain: Story = {
    args: { checkEvery: 1_000 },
    play: async ({ canvas }) => {
        await userEvent.type(await canvas.findByLabelText(/Note/), 'Prices?');
        await userEvent.click(
            canvas.getByRole('button', { name: 'Request changes' }),
        );
        await canvas.findByText(/^You requested changes on/);
        await userEvent.click(
            await canvas.findByRole(
                'button',
                { name: 'Show the newer version' },
                { timeout: 5_000 },
            ),
        );
        await expect(
            await canvas.findByText(
                /^You requested changes on an earlier version/,
            ),
        ).toBeVisible();
        await expect(canvas.getByLabelText(/Note/)).toHaveValue('');
    },
};

/** A newer version: said, and shown only once asked for. */
export const NewerVersion: Story = {
    args: { checkEvery: 100 },
    play: async ({ canvas }) => {
        await expect(
            await canvas.findByText('A newer version of this page exists.'),
        ).toBeVisible();
        await expect(
            canvas.getByText(/Please read this contract/),
        ).toBeVisible();
        await userEvent.click(
            canvas.getByRole('button', { name: 'Show the newer version' }),
        );
        await expect(
            await canvas.findByText(/saved while you were reading/),
        ).toBeVisible();
        await expect(
            canvas.queryByText('A newer version of this page exists.'),
        ).toBeNull();
        await expect(
            canvas.getByRole('heading', { name: 'Services contract' }),
        ).toHaveFocus();
    },
};
