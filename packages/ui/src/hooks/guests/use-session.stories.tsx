import * as React from 'react';

import { GuestsClient } from '@busypeople/lib/guests/client';
import { createLoggedAxios } from '@busypeople/lib/http/logged-axios';
import { getLogger } from '@busypeople/lib/logger/get';
import { installGuestMock } from '@busypeople/lib/mocks/guests';
import MemoryStorage from '@busypeople/lib/storage/MemoryStorage';
import Storage from '@busypeople/lib/storage/Storage';
import { GuestEntry } from '@busypeople/ui/components/guest-entry';
import GuestsContext from '@busypeople/ui/hooks/guests/context';
import useGuestSession from '@busypeople/ui/hooks/guests/use-session';
import StorageContext from '@busypeople/ui/hooks/storage/context';
import { cn } from '@busypeople/ui/lib/utils';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent } from 'storybook/test';

/** The entry by a link, as the guests' pages show it. */
function Entry({ token }: { token: string }) {
    const { failure, invitation, session, ...actions } = useGuestSession(token);
    if (failure) return <p>{`Failure: ${failure}`}</p>;
    if (!invitation) return <p>Loading</p>;
    if (session?.name) {
        return <p>{`${session.name} reads a ${invitation.kind}`}</p>;
    }
    return (
        <GuestEntry
            {...actions}
            invitation={invitation}
            verified={session !== null}
        />
    );
}

/** A browser: its storage, and the mock's server. */
function Browser({ resendIn, tokens }: { resendIn: number; tokens: string[] }) {
    const [storage] = React.useState(() => new Storage(new MemoryStorage()));
    const [server] = React.useState(() => new Map<string, string>());
    const [client] = React.useState(() => {
        const http = createLoggedAxios(getLogger('stories:guests'));
        installGuestMock(http, {
            latency: 0,
            resendIn,
            storage: {
                getItem: (k) => server.get(k) ?? null,
                setItem: (k, v) => void server.set(k, v),
            },
        });
        return new GuestsClient({
            http,
            locale: () => 'en_US',
            serverURL: 'https://api.example.com',
        });
    });
    const [token, setToken] = React.useState(tokens[0]);
    return (
        <StorageContext.Provider value={storage}>
            <GuestsContext.Provider value={client}>
                <div className={cn('flex', 'flex-col', 'gap-4', 'max-w-xl')}>
                    <Entry key={token} token={token} />
                    {tokens.map((t) => (
                        <button
                            key={t}
                            type="button"
                            onClick={() => setToken(t)}
                        >
                            {`Open ${t}`}
                        </button>
                    ))}
                    <button type="button" onClick={() => server.clear()}>
                        End the sessions
                    </button>
                </div>
            </GuestsContext.Provider>
        </StorageContext.Provider>
    );
}

const meta: Meta<typeof Browser> = {
    args: { resendIn: 30, tokens: ['page', 'call', 'other'] },
    component: Browser,
    title: 'Hooks/Guests/UseSession',
};

export default meta;
type Story = StoryObj<typeof Browser>;

/**
 * The code, the name, then the page. The call of the same workspace opens
 * at once; another workspace asks for its own code.
 */
export const Enters: Story = {
    play: async ({ canvas }) => {
        await expect(
            await canvas.findByRole('heading', {
                name: 'Ada Martin invites you to read a page',
            }),
        ).toBeVisible();
        await expect(canvas.getByText(/a code to j\*\*\*@/)).toBeVisible();
        await userEvent.click(
            canvas.getByRole('button', { name: 'Send the code' }),
        );
        const code = await canvas.findByLabelText(/Code received by email/);
        await expect(code).toHaveFocus();
        await expect(canvas.getByText(/works for 10 minutes/)).toBeVisible();
        await userEvent.type(code, '123 456{Enter}');

        const name = await canvas.findByLabelText(/Your name/);
        await userEvent.type(name, '  Joe Doe {Enter}');
        await expect(
            await canvas.findByText('Joe Doe reads a page'),
        ).toBeVisible();

        await userEvent.click(
            canvas.getByRole('button', { name: 'Open call' }),
        );
        await expect(
            await canvas.findByText('Joe Doe reads a call'),
        ).toBeVisible();

        await userEvent.click(
            canvas.getByRole('button', { name: 'Open other' }),
        );
        await expect(
            await canvas.findByRole('button', { name: 'Send the code' }),
        ).toBeVisible();

        // Ended by the server: a code again.
        await userEvent.click(
            canvas.getByRole('button', { name: 'End the sessions' }),
        );
        await userEvent.click(
            canvas.getByRole('button', { name: 'Open page' }),
        );
        await expect(
            await canvas.findByRole('button', { name: 'Send the code' }),
        ).toBeVisible();
    },
};

/** Wrong codes are counted; after the last one, only a new code works. */
export const WrongCodes: Story = {
    args: { resendIn: 1 },
    play: async ({ canvas }) => {
        await userEvent.click(
            await canvas.findByRole('button', { name: 'Send the code' }),
        );
        const code = await canvas.findByLabelText(/Code received by email/);
        // Too short: not sent, so no attempt is lost.
        await userEvent.type(code, '123{Enter}');
        await expect(code).toBeInvalid();
        for (const left of [
            '4 attempts left',
            '3 attempts left',
            '2 attempts left',
            '1 attempt left',
        ]) {
            await userEvent.clear(code);
            await userEvent.type(code, '111111{Enter}');
            await expect(
                await canvas.findByText(`This code is wrong. ${left}.`),
            ).toBeVisible();
        }
        await userEvent.type(code, '{Enter}');
        await expect(
            await canvas.findByText('Too many wrong codes. Ask for a new one.'),
        ).toBeVisible();
        const verify = canvas.getByRole('button', { name: 'Verify' });
        await expect(verify).toBeDisabled();
        // Why stays said, whatever is typed.
        await userEvent.type(code, '123456');
        await expect(code).toHaveValue('111111');
        await expect(
            canvas.getByText('Too many wrong codes. Ask for a new one.'),
        ).toBeVisible();

        await userEvent.click(
            await canvas.findByRole(
                'button',
                { name: 'Send a new code' },
                { timeout: 3000 },
            ),
        );
        await expect(
            await canvas.findByText(/A new code was sent/),
        ).toBeVisible();
        await expect(code).toHaveValue('');
        await expect(code).toHaveFocus();
        await expect(verify).toBeEnabled();
        await userEvent.type(code, '000000{Enter}');
        await expect(
            await canvas.findByText(
                'This code has expired. Ask for a new one.',
            ),
        ).toBeVisible();
    },
};

/** A code sent less than a minute ago: it's the one to enter. */
export const AskedTooSoon: Story = {
    args: { tokens: ['soon', 'daily'] },
    play: async ({ canvas }) => {
        await userEvent.click(
            await canvas.findByRole('button', { name: 'Send the code' }),
        );
        await expect(
            await canvas.findByLabelText(/Code received by email/),
        ).toHaveFocus();
        await expect(
            canvas.getByRole('button', { name: /New code in 4\d seconds/ }),
        ).toBeDisabled();

        // Too many today: when another can be asked for.
        await userEvent.click(
            canvas.getByRole('button', { name: 'Open daily' }),
        );
        await userEvent.click(
            await canvas.findByRole('button', { name: 'Send the code' }),
        );
        await expect(
            await canvas.findByText(/another one in 1[34] hours/),
        ).toBeVisible();
    },
};

/** After a reload: the code already received, without another one. */
export const HasACode: Story = {
    play: async ({ canvas }) => {
        await userEvent.click(
            await canvas.findByRole('button', {
                name: 'I already have a code',
            }),
        );
        await expect(
            await canvas.findByLabelText(/Code received by email/),
        ).toHaveFocus();
        await expect(
            canvas.getByRole('button', { name: 'Send a new code' }),
        ).toBeEnabled();
        await userEvent.keyboard('123456{Enter}');
        await expect(await canvas.findByLabelText(/Your name/)).toBeVisible();
    },
};

/** An invitation withdrawn, or past: why, and nothing to fill in. */
export const Closed: Story = {
    args: { tokens: ['revoked', 'expired', 'off'] },
    play: async ({ canvas }) => {
        await expect(await canvas.findByText('Failure: revoked')).toBeVisible();
        await userEvent.click(
            canvas.getByRole('button', { name: 'Open expired' }),
        );
        await expect(await canvas.findByText('Failure: expired')).toBeVisible();
        await userEvent.click(canvas.getByRole('button', { name: 'Open off' }));
        await expect(await canvas.findByText('Failure: off')).toBeVisible();
    },
};
