import { DEFAULT_CALENDAR_SETTINGS } from '@busypeople/lib/calendars/settings';
import { DateTime } from '@busypeople/lib/time/types';
import type { CalendarsApi } from '@busypeople/server/client/api';
import {
    MemberFreeSlot,
    MemberLocalTime,
} from '@busypeople/ui/components/member-availability';
import APIContext from '@busypeople/ui/hooks/api/context';
import apiDefault from '@busypeople/ui/hooks/api/default';
import AuthContext, { type User } from '@busypeople/ui/hooks/auth/context';
import authDefault from '@busypeople/ui/hooks/auth/default';
import WorkspaceSettingsContext from '@busypeople/ui/hooks/workspace-settings/context';
import workspaceSettingsDefault from '@busypeople/ui/hooks/workspace-settings/default';
import { cn } from '@busypeople/ui/lib/utils';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor } from 'storybook/test';

/** The next free slot asked: an hour from now, as long as asked for. */
const nextFree = fn((_w: string, _u: string, duration?: number) => {
    const start = DateTime.now().plus({ hours: 1 }).startOf('hour');
    return Promise.resolve({
        data: {
            duration: duration ?? 30,
            end: start
                .plus({ minutes: duration ?? 30 })
                .toUTC()
                .toISO(),
            searched_until: start.plus({ days: 30 }).toUTC().toISO(),
            start: start.toUTC().toISO(),
        },
    });
});

/** The user (in Paris), calendars on, slots of 30 min by default. */
function Harness() {
    return (
        <APIContext.Provider
            value={{
                ...apiDefault,
                calendars: {
                    calendarsMembersUserNextFreeGet: nextFree,
                } as unknown as CalendarsApi,
            }}
        >
            <AuthContext.Provider
                value={{
                    ...authDefault,
                    ready: true,
                    user: { id: 'me', time_zone: 'Europe/Paris' } as User,
                }}
            >
                <WorkspaceSettingsContext.Provider
                    value={{
                        ...workspaceSettingsDefault,
                        calendars: {
                            ...DEFAULT_CALENDAR_SETTINGS,
                            enabled: true,
                            freeSlotMinutes: 30,
                        },
                        ready: true,
                    }}
                >
                    <div className={cn('flex', 'flex-col', 'gap-2', 'w-72')}>
                        <div data-testid="same">
                            <MemberLocalTime zone="Europe/Berlin" />
                        </div>
                        <div data-testid="far">
                            <MemberLocalTime zone="Asia/Kolkata" />
                        </div>
                        <div data-testid="unknown">
                            <MemberLocalTime zone={null} />
                        </div>
                        <MemberFreeSlot user="bob" workspaceId="w1" />
                    </div>
                </WorkspaceSettingsContext.Provider>
            </AuthContext.Provider>
        </APIContext.Provider>
    );
}

const meta: Meta<typeof Harness> = {
    component: Harness,
    title: 'UI/MemberAvailability',
};

export default meta;
type Story = StoryObj<typeof Harness>;

/**
 * Their time against the user's, and the next slot free for both: 30 min by
 * default, then a length picked or typed, each searched again, with a
 * link to a new event there with them.
 */
export const TimeAndNextFreeSlot: Story = {
    play: async ({ canvas }) => {
        await expect(canvas.getByTestId('same')).toHaveTextContent(
            'Same time zone as you',
        );
        await expect(canvas.getByTestId('far')).toHaveTextContent(
            /for them \(Kolkata\) · 4 hr 30 min ahead of you/,
        );
        await expect(canvas.getByTestId('unknown')).toBeEmptyDOMElement();

        // Free for both the user and them.
        await expect(
            canvas.getByText('Next free slot for you both'),
        ).toBeInTheDocument();
        const schedule = await canvas.findByRole('link', { name: 'Schedule' });
        await expect(nextFree).toHaveBeenLastCalledWith('w1', 'bob', 30);
        await expect(schedule.getAttribute('href')).toMatch(
            /^\/calendar\/new\?new=.+&with=bob$/,
        );

        await userEvent.click(canvas.getByRole('button', { name: '1 hr' }));
        await waitFor(() =>
            expect(nextFree).toHaveBeenLastCalledWith('w1', 'bob', 60),
        );

        // Typed in hours and minutes: 1 hr 30 min.
        await userEvent.click(canvas.getByRole('button', { name: 'Custom…' }));
        const hours = canvas.getByRole('spinbutton', { name: 'Hours' });
        const minutes = canvas.getByRole('spinbutton', { name: 'Minutes' });
        await userEvent.clear(hours);
        await userEvent.type(hours, '1');
        await userEvent.clear(minutes);
        await userEvent.type(minutes, '30{Enter}');
        await waitFor(() =>
            expect(nextFree).toHaveBeenLastCalledWith('w1', 'bob', 90),
        );
        await expect(
            canvas.getByRole('button', { name: '1 hr 30 min' }),
        ).toHaveAttribute('aria-pressed', 'true');

        // Minutes off the steps: rounded to 5.
        await userEvent.click(
            canvas.getByRole('button', { name: '1 hr 30 min' }),
        );
        await userEvent.clear(
            canvas.getByRole('spinbutton', { name: 'Hours' }),
        );
        const off = canvas.getByRole('spinbutton', { name: 'Minutes' });
        await userEvent.clear(off);
        await userEvent.type(off, '47{Enter}');
        await waitFor(() =>
            expect(nextFree).toHaveBeenLastCalledWith('w1', 'bob', 45),
        );
    },
};
