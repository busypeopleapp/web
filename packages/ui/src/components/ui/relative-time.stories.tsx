import * as React from 'react';

import { RelativeTime } from '@busypeople/ui/components/relative-time';
import AuthContext, { type User } from '@busypeople/ui/hooks/auth/context';
import authDefault from '@busypeople/ui/hooks/auth/default';
import I18NProvider from '@busypeople/ui/hooks/i18n/provider';
import useI18N from '@busypeople/ui/hooks/i18n/use';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { DateTime } from 'luxon';
import { expect, userEvent, waitFor, within } from 'storybook/test';

/** Years ago, whenever the tests run: the exact date stays the same. */
const AT = '2020-12-24T07:22:06Z';

/** A user in Paris (one hour ahead of UTC on that day). */
const inParis = (Story: React.ComponentType) => (
    <AuthContext.Provider
        value={{
            ...authDefault,
            user: { id: 'me', time_zone: 'Europe/Paris' } as User,
        }}
    >
        <Story />
    </AuthContext.Provider>
);

/** Hovers the moment, and reads what shows. */
async function hoverOf(canvasElement: HTMLElement): Promise<HTMLElement> {
    const time = canvasElement.querySelector('time');
    await userEvent.hover(time!);
    return within(canvasElement.ownerDocument.body).findByRole('tooltip');
}

const meta: Meta<typeof RelativeTime> = {
    args: { at: AT },
    component: RelativeTime,
    decorators: [inParis],
    title: 'UI/RelativeTime',
};

export default meta;
type Story = StoryObj<typeof RelativeTime>;

/** The exact date on hover, to the second, in the user's time zone. */
export const Exact: Story = {
    play: async ({ canvasElement }) => {
        const time = canvasElement.querySelector('time');
        await expect(time).toHaveTextContent(/^\d+ years ago$/);
        await expect(time).toHaveAttribute(
            'datetime',
            '2020-12-24T08:22:06.000+01:00',
        );
        await expect(await hoverOf(canvasElement)).toHaveTextContent(
            /^Thursday, December 24, 2020 8:22:06 AM$/,
        );
    },
};

/** A minute ago: in words, still exact on hover. */
export const AMinuteAgo: Story = {
    play: async ({ canvas, canvasElement }) => {
        await expect(canvas.getByText('a minute ago')).toBeInTheDocument();
        await expect(await hoverOf(canvasElement)).toHaveTextContent(
            /\d{4} \d{1,2}:\d{2}:\d{2} [AP]M$/,
        );
    },
    render: () => <RelativeTime at={DateTime.now().minus({ seconds: 60 })} />,
};

/** Turns the interface to French. */
function InFrench({ children }: React.PropsWithChildren) {
    const { setLocale } = useI18N();
    React.useEffect(() => {
        setLocale('fr_FR');
    }, [setLocale]);
    return children;
}

/** In French, starting with a capital letter. */
export const French: Story = {
    decorators: [
        (Story) => (
            <I18NProvider>
                <InFrench>
                    <Story />
                </InFrench>
            </I18NProvider>
        ),
    ],
    play: async ({ canvas, canvasElement }) => {
        await canvas.findByText(/^il y a \d+ ans$/);
        await expect(await hoverOf(canvasElement)).toHaveTextContent(
            /^Jeudi 24 décembre 2020 08:22:06$/,
        );
    },
};

/** Within a sentence: only the moment has its date on hover. */
export const InASentence: Story = {
    args: { sentence: (ago) => `Created on May 2, last used ${ago}.` },
    play: async ({ canvasElement }) => {
        await expect(canvasElement).toHaveTextContent(
            /^Created on May 2, last used \d+ years ago\.$/,
        );
        await expect(canvasElement.querySelector('time')).toHaveTextContent(
            /^\d+ years ago$/,
        );
    },
};

/** A due date: the day alone. */
export const DateOnly: Story = {
    args: { dateOnly: true },
    play: async ({ canvasElement }) => {
        await expect(canvasElement.querySelector('time')).toHaveAttribute(
            'datetime',
            '2020-12-24',
        );
        await expect(await hoverOf(canvasElement)).toHaveTextContent(
            /^Thursday, December 24, 2020$/,
        );
    },
};

/** Reached by keyboard, its date then shown, with more around it. */
export const ByKeyboard: Story = {
    args: { tooltip: (exact) => `Edited by Ada, ${exact}` },
    play: async ({ canvasElement }) => {
        await userEvent.tab();
        await expect(canvasElement.querySelector('time')).toHaveFocus();
        await expect(
            await within(canvasElement.ownerDocument.body).findByRole(
                'tooltip',
            ),
        ).toHaveTextContent(
            /^Edited by Ada, Thursday, December 24, 2020 8:22:06 AM$/,
        );
    },
};

/** Inside a link or a button: not one more stop for the keyboard. */
export const NotFocusable: Story = {
    args: { focusable: false },
    play: async ({ canvasElement }) => {
        await waitFor(() =>
            expect(canvasElement.querySelector('time')).not.toHaveAttribute(
                'tabindex',
            ),
        );
    },
};

/** A date that can't be read: nothing. */
export const Unreadable: Story = {
    args: { at: 'not a date' },
    play: async ({ canvasElement }) => {
        await expect(canvasElement.querySelector('time')).toBeNull();
    },
};
