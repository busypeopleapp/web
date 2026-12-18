import * as React from 'react';

import type { UsersApi } from '@busypeople/server/client/api';
import APIContext from '@busypeople/ui/hooks/api/context';
import apiDefault from '@busypeople/ui/hooks/api/default';
import AuthContext, { type User } from '@busypeople/ui/hooks/auth/context';
import authDefault from '@busypeople/ui/hooks/auth/default';
import useLocaleSync, {
    useSetUserLocale,
} from '@busypeople/ui/hooks/auth/use-locale-sync';
import I18NProvider from '@busypeople/ui/hooks/i18n/provider';
import useI18N from '@busypeople/ui/hooks/i18n/use';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor } from 'storybook/test';

const patch = fn(() => Promise.resolve({ data: {} }));
const SYNCED = 'busypeople-locale-synced:me';

const Harness = () => {
    useLocaleSync();
    const { locale } = useI18N();
    const setUserLocale = useSetUserLocale();
    return (
        <div>
            <span data-testid="locale">{locale.code}</span>
            <button type="button" onClick={() => setUserLocale('fr_FR')}>
                French
            </button>
        </div>
    );
};

/** The user with `locale` on the server, kept as the auth provider does. */
const withServer =
    (locale: string) =>
    (Story: React.ComponentType): React.ReactElement => {
        const Providers = () => {
            const [user, setUser] = React.useState<User>({
                id: 'me',
                locale,
            } as User);
            return (
                <APIContext.Provider
                    value={{
                        ...apiDefault,
                        ready: true,
                        users: { usersMePatch: patch } as unknown as UsersApi,
                    }}
                >
                    <AuthContext.Provider
                        value={{
                            ...authDefault,
                            ready: true,
                            updateUser: (changes) =>
                                setUser((u) => ({ ...u, ...changes })),
                            user,
                        }}
                    >
                        <I18NProvider>
                            <Story />
                        </I18NProvider>
                    </AuthContext.Provider>
                </APIContext.Provider>
            );
        };
        return <Providers />;
    };

const meta: Meta<typeof Harness> = {
    beforeEach: () => {
        patch.mockClear();
        localStorage.removeItem('locale');
        localStorage.removeItem(SYNCED);
        return () => {
            localStorage.removeItem('locale');
            localStorage.removeItem(SYNCED);
        };
    },
    component: Harness,
    title: 'Hooks/useLocaleSync',
};

export default meta;
type Story = StoryObj<typeof Harness>;

/** First time on this browser: its language goes to the server. */
export const FirstTime: Story = {
    decorators: [withServer('fr_FR')],
    play: async ({ canvas }) => {
        await waitFor(() =>
            expect(patch).toHaveBeenCalledWith({ locale: 'en_US' }),
        );
        await expect(canvas.getByTestId('locale')).toHaveTextContent('en_US');
        await expect(localStorage.getItem(SYNCED)).toBe('1');
    },
};

/** Settled already: the server's language applies here. */
export const FromServer: Story = {
    beforeEach: () => {
        localStorage.setItem(SYNCED, '1');
    },
    decorators: [withServer('fr_FR')],
    play: async ({ canvas }) => {
        await waitFor(() =>
            expect(canvas.getByTestId('locale')).toHaveTextContent('fr_FR'),
        );
        await expect(patch).not.toHaveBeenCalled();
    },
};

/** Chosen here: applied at once, and saved on the server. */
export const ChosenHere: Story = {
    beforeEach: () => {
        localStorage.setItem(SYNCED, '1');
    },
    decorators: [withServer('en_US')],
    play: async ({ canvas }) => {
        await userEvent.click(canvas.getByRole('button', { name: 'French' }));
        await waitFor(() =>
            expect(canvas.getByTestId('locale')).toHaveTextContent('fr_FR'),
        );
        await expect(patch).toHaveBeenCalledWith({ locale: 'fr_FR' });
    },
};
