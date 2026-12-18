import {
    credentialError,
    MOCK_REQUEST_OPTIONS,
    mfaRefusal,
    mockCredential,
    stubCredentials,
} from '@busypeople/lib/mocks/mfa';
import type {
    SessionsApi,
    SessionsPostOutputMfa,
} from '@busypeople/server/client/api';
import { MfaChallenge } from '@busypeople/ui/components/mfa-challenge';
import APIContext from '@busypeople/ui/hooks/api/context';
import apiDefault from '@busypeople/ui/hooks/api/default';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor } from 'storybook/test';

const answer = fn();
const get = fn();

const signedIn = {
    data: {
        device: null,
        mfa: null,
        session: { id: 's1', token: 't1' },
        user: { id: 'u1' },
    },
};

/** A challenge: an app and a key, recovery codes, a week of trust. */
function challenge(
    changes: Partial<SessionsPostOutputMfa> = {},
): SessionsPostOutputMfa {
    return {
        attempts_left: 5,
        challenge: 'c1',
        expires: '2030-01-01T00:00:00Z',
        factors: ['totp', 'webauthn', 'recovery_code'],
        optional: false,
        trust_days: 7,
        webauthn: MOCK_REQUEST_OPTIONS,
        ...changes,
    };
}

const meta: Meta<typeof MfaChallenge> = {
    args: {
        mfa: challenge(),
        onCancel: fn(),
        onEnd: fn(),
        onSignedIn: fn(),
    },
    beforeEach: () => {
        answer.mockReset();
        answer.mockResolvedValue(signedIn);
        get.mockReset();
        get.mockResolvedValue(mockCredential('assertion'));
        return stubCredentials({ get });
    },
    component: MfaChallenge,
    decorators: [
        (Story) => (
            <APIContext.Provider
                value={{
                    ...apiDefault,
                    ready: true,
                    sessions: {
                        sessionsMfaPost: answer,
                    } as unknown as SessionsApi,
                }}
            >
                <div style={{ maxWidth: 420 }}>
                    <Story />
                </div>
            </APIContext.Provider>
        ),
    ],
    title: 'UI/MfaChallenge',
};

export default meta;
type Story = StoryObj<typeof MfaChallenge>;

/**
 * A security key first: the browser signs the challenge's options, the
 * assertion goes with the browser's trust.
 */
export const SecurityKeyFirst: Story = {
    play: async ({ args, canvas }) => {
        await userEvent.click(
            canvas.getByRole('checkbox', {
                name: 'Trust this browser for 7 days',
            }),
        );
        await userEvent.click(
            canvas.getByRole('button', { name: 'Use your security key' }),
        );
        await waitFor(() => expect(args.onSignedIn).toHaveBeenCalledOnce());
        await expect(get).toHaveBeenCalledOnce();
        await expect(answer).toHaveBeenCalledWith({
            assertion: mockCredential('assertion').toJSON(),
            challenge: 'c1',
            factor: 'webauthn',
            trust_browser: true,
        });
        // The other ways stay.
        await expect(
            canvas.getByRole('button', {
                name: 'Use your authenticator app instead',
            }),
        ).toBeVisible();
        await expect(
            canvas.getByRole('button', { name: 'Use a recovery code' }),
        ).toBeVisible();
    },
};

/** The browser's dialog closed: nothing sent, nothing said. */
export const KeyCancelled: Story = {
    play: async ({ args, canvas }) => {
        get.mockRejectedValue(credentialError('NotAllowedError'));
        await userEvent.click(
            canvas.getByRole('button', { name: 'Use your security key' }),
        );
        await waitFor(() => expect(get).toHaveBeenCalledOnce());
        await expect(answer).not.toHaveBeenCalled();
        await expect(args.onSignedIn).not.toHaveBeenCalled();
        await expect(canvas.queryByRole('alert')).toBeNull();
    },
};

/** A key refused: said, with the attempts left. */
export const KeyRefused: Story = {
    play: async ({ canvas }) => {
        answer.mockRejectedValue(
            mfaRefusal('MfaInvalid', 401, { attempts_left: 3 }),
        );
        await userEvent.click(
            canvas.getByRole('button', { name: 'Use your security key' }),
        );
        await expect(
            await canvas.findByText(
                'Your security key was refused. 3 attempts left.',
            ),
        ).toBeVisible();
    },
};

/** The last attempt refused: no attempts left, said in words. */
export const NoAttemptsLeft: Story = {
    play: async ({ canvas }) => {
        answer.mockRejectedValue(
            mfaRefusal('MfaInvalid', 401, { attempts_left: 0 }),
        );
        await userEvent.click(
            canvas.getByRole('button', { name: 'Use your security key' }),
        );
        await expect(
            await canvas.findByText(
                'Your security key was refused. No attempts left.',
            ),
        ).toBeVisible();
    },
};

/** An app's code instead: spaces dropped; a wrong one says what is left. */
export const AppCode: Story = {
    play: async ({ args, canvas }) => {
        await userEvent.click(
            canvas.getByRole('button', {
                name: 'Use your authenticator app instead',
            }),
        );
        answer.mockRejectedValueOnce(
            mfaRefusal('MfaInvalid', 401, { attempts_left: 1 }),
        );
        const code = canvas.getByRole('textbox', {
            name: /Authentication code/,
        });
        await userEvent.type(code, '000 000');
        await userEvent.click(canvas.getByRole('button', { name: 'Verify' }));
        await expect(
            await canvas.findByText('This code is wrong. 1 attempt left.'),
        ).toBeVisible();
        await userEvent.clear(code);
        await userEvent.type(code, '123 456');
        await userEvent.click(canvas.getByRole('button', { name: 'Verify' }));
        await waitFor(() => expect(args.onSignedIn).toHaveBeenCalledOnce());
        await expect(answer).toHaveBeenLastCalledWith({
            challenge: 'c1',
            code: '123456',
            factor: 'totp',
            trust_browser: false,
        });
    },
};

/** No key: the app's code first; a recovery code as a last resort. */
export const RecoveryCode: Story = {
    args: {
        mfa: challenge({
            factors: ['totp', 'recovery_code'],
            webauthn: undefined,
        }),
    },
    play: async ({ args, canvas }) => {
        await expect(
            canvas.queryByRole('button', { name: 'Use your security key' }),
        ).toBeNull();
        await userEvent.click(
            canvas.getByRole('button', { name: 'Use a recovery code' }),
        );
        await userEvent.type(
            canvas.getByRole('textbox', { name: /Recovery code/ }),
            'abcde-fghij',
        );
        await userEvent.click(canvas.getByRole('button', { name: 'Verify' }));
        await waitFor(() => expect(args.onSignedIn).toHaveBeenCalledOnce());
        await expect(answer).toHaveBeenCalledWith(
            expect.objectContaining({
                code: 'abcde-fghij',
                factor: 'recovery_code',
            }),
        );
    },
};

/** Expired, or too many attempts: over, back to signing in. */
export const Ends: Story = {
    args: { mfa: challenge({ factors: ['totp'], webauthn: undefined }) },
    play: async ({ args, canvas }) => {
        answer.mockRejectedValueOnce(mfaRefusal('MfaChallengeExpired', 401));
        const code = canvas.getByRole('textbox', {
            name: /Authentication code/,
        });
        await userEvent.type(code, '123456');
        await userEvent.click(canvas.getByRole('button', { name: 'Verify' }));
        await waitFor(() => expect(args.onEnd).toHaveBeenCalledWith('expired'));

        answer.mockRejectedValueOnce(mfaRefusal('MfaTooManyAttempts', 429));
        await userEvent.click(canvas.getByRole('button', { name: 'Verify' }));
        await waitFor(() =>
            expect(args.onEnd).toHaveBeenLastCalledWith('too_many_attempts'),
        );
    },
};

/** Optional, no trust: skipped; no trust choice shown. */
export const Optional: Story = {
    args: {
        mfa: challenge({
            factors: ['totp'],
            optional: true,
            trust_days: 0,
            webauthn: undefined,
        }),
    },
    play: async ({ args, canvas }) => {
        await expect(canvas.queryByRole('checkbox')).toBeNull();
        await userEvent.click(
            canvas.getByRole('button', { name: 'Skip for now' }),
        );
        await waitFor(() => expect(args.onSignedIn).toHaveBeenCalledOnce());
        await expect(answer).toHaveBeenCalledWith({
            challenge: 'c1',
            factor: 'skip',
        });
    },
};

/** Cancel: back to the sign-in form. */
export const Cancel: Story = {
    play: async ({ args, canvas }) => {
        await userEvent.click(canvas.getByRole('button', { name: 'Cancel' }));
        await expect(args.onCancel).toHaveBeenCalledOnce();
    },
};
