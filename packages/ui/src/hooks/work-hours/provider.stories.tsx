import * as React from 'react';

import { reportOutsideWorkHours } from '@busypeople/lib/work-hours/refusals';
import type {
    WorkspacesApi,
    WorkspacesWorkHoursOutput,
} from '@busypeople/server/client/api';
import APIContext from '@busypeople/ui/hooks/api/context';
import apiDefault from '@busypeople/ui/hooks/api/default';
import AuthContext, { type User } from '@busypeople/ui/hooks/auth/context';
import authDefault from '@busypeople/ui/hooks/auth/default';
import WorkHoursProvider from '@busypeople/ui/hooks/work-hours/provider';
import useWorkHours from '@busypeople/ui/hooks/work-hours/use';
import WorkspaceContext, {
    type Workspace,
} from '@busypeople/ui/hooks/workspace/context';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';

const ME = 'me';

/**
 * Tomorrow's day in Paris: its only worked morning is never now, whatever
 * day the stories run.
 */
const tomorrow = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Europe/Paris',
    weekday: 'long',
})
    .format(new Date(Date.now() + 24 * 60 * 60 * 1000))
    .toLowerCase();

/** Closed now: the restrictions that are on refuse. */
const closed: WorkspacesWorkHoursOutput = {
    exempt: [],
    restrictions: { calendar: false, calls: true, chat: true },
    schedule: Object.fromEntries(
        [
            'friday',
            'monday',
            'saturday',
            'sunday',
            'thursday',
            'tuesday',
            'wednesday',
        ].map((day) => [
            day,
            day === tomorrow ? [{ end: '12:00', start: '08:00' }] : [],
        ]),
    ),
    time_zone: 'Europe/Paris',
};

/** Every hour worked. */
const open: WorkspacesWorkHoursOutput = {
    ...closed,
    schedule: Object.fromEntries(
        Object.keys(closed.schedule).map((day) => [
            day,
            [{ end: '24:00', start: '00:00' }],
        ]),
    ),
};

const Harness = () => {
    const { applies, isExempt, ready, restricted } = useWorkHours();
    return (
        <dl>
            <dt>ready</dt>
            <dd data-testid="ready">{String(ready)}</dd>
            <dt>exempt</dt>
            <dd data-testid="exempt">{String(isExempt)}</dd>
            <dt>chat applies</dt>
            <dd data-testid="applies-chat">{String(applies.chat)}</dd>
            <dt>chat restricted</dt>
            <dd data-testid="chat">{String(restricted.chat)}</dd>
            <dt>calls restricted</dt>
            <dd data-testid="calls">{String(restricted.calls)}</dd>
            <dt>calendar restricted</dt>
            <dd data-testid="calendar">{String(restricted.calendar)}</dd>
        </dl>
    );
};

const get = fn();

/** Providers answering `GET /workspaces/work-hours` with `hours`. */
const withHours =
    (hours: WorkspacesWorkHoursOutput) => (Story: React.ComponentType) => {
        get.mockReset();
        get.mockResolvedValue({ data: hours });
        return (
            <APIContext.Provider
                value={{
                    ...apiDefault,
                    ready: true,
                    workspaces: {
                        workspacesWorkHoursGet: get,
                    } as unknown as WorkspacesApi,
                }}
            >
                <AuthContext.Provider
                    value={{
                        ...authDefault,
                        ready: true,
                        user: { id: ME } as User,
                    }}
                >
                    <WorkspaceContext.Provider
                        value={{
                            ready: true,
                            workspace: { id: 'w1' } as Workspace,
                        }}
                    >
                        <WorkHoursProvider>
                            <Story />
                        </WorkHoursProvider>
                    </WorkspaceContext.Provider>
                </AuthContext.Provider>
            </APIContext.Provider>
        );
    };

/** A refusal as axios rejects it. */
const refusal = (url: string) => ({
    config: { url },
    response: {
        data: { message: 'Outside working hours', type: 'OutsideWorkHours' },
        status: 403,
    },
});

const meta: Meta<typeof Harness> = {
    component: Harness,
    title: 'Hooks/useWorkHours',
};

export default meta;
type Story = StoryObj<typeof Harness>;

/** Outside working hours: the restrictions that are on refuse now. */
export const Outside: Story = {
    decorators: [withHours(closed)],
    play: async ({ canvas }) => {
        await waitFor(() =>
            expect(canvas.getByTestId('ready')).toHaveTextContent('true'),
        );
        await expect(get).toHaveBeenCalledWith('w1');
        await expect(canvas.getByTestId('chat')).toHaveTextContent('true');
        await expect(canvas.getByTestId('calls')).toHaveTextContent('true');
        // Off: never restricted.
        await expect(canvas.getByTestId('calendar')).toHaveTextContent('false');
    },
};

/** Within working hours: nothing refused, though the restrictions apply. */
export const Within: Story = {
    decorators: [withHours(open)],
    play: async ({ canvas }) => {
        await waitFor(() =>
            expect(canvas.getByTestId('ready')).toHaveTextContent('true'),
        );
        await expect(canvas.getByTestId('applies-chat')).toHaveTextContent(
            'true',
        );
        await expect(canvas.getByTestId('chat')).toHaveTextContent('false');
    },
};

/** An exempt member: nothing applies. */
export const Exempt: Story = {
    decorators: [withHours({ ...closed, exempt: [ME] })],
    play: async ({ canvas }) => {
        await waitFor(() =>
            expect(canvas.getByTestId('exempt')).toHaveTextContent('true'),
        );
        await expect(canvas.getByTestId('applies-chat')).toHaveTextContent(
            'false',
        );
        await expect(canvas.getByTestId('chat')).toHaveTextContent('false');
    },
};

/** Focus soon after reading them: not read again (they rarely change). */
export const FocusReadsLater: Story = {
    decorators: [withHours(closed)],
    play: async ({ canvas }) => {
        await waitFor(() =>
            expect(canvas.getByTestId('ready')).toHaveTextContent('true'),
        );
        const reads = get.mock.calls.length;
        window.dispatchEvent(new Event('focus'));
        document.dispatchEvent(new Event('visibilitychange'));
        await new Promise((r) => setTimeout(r, 100));
        await expect(get.mock.calls.length).toBe(reads);
    },
};

/**
 * A request refused: the dialog explains it with the hours, and the hours
 * are read again.
 */
export const Refused: Story = {
    decorators: [withHours(closed)],
    play: async ({ canvas, canvasElement }) => {
        await waitFor(() =>
            expect(canvas.getByTestId('ready')).toHaveTextContent('true'),
        );
        const reads = get.mock.calls.length;
        await reportOutsideWorkHours(
            refusal('https://api/chats/c1/messages'),
        ).catch(() => undefined);

        const body = within(canvasElement.ownerDocument.body);
        await expect(
            await body.findByText(
                'Your workspace only allows writing in chats during its working hours. You can still read them.',
            ),
        ).toBeInTheDocument();
        await expect(
            body.getByText('Working hours (Europe/Paris)'),
        ).toBeInTheDocument();
        await expect(
            body.getByText(/Working hours start again/),
        ).toBeInTheDocument();
        await expect(body.getAllByText('Not worked')).toHaveLength(6);
        await expect(body.getByText('8:00 AM – 12:00 PM')).toBeInTheDocument();
        await waitFor(() =>
            expect(get.mock.calls.length).toBeGreaterThan(reads),
        );

        await userEvent.click(body.getByRole('button', { name: 'Understood' }));
        await waitFor(() =>
            expect(
                body.queryByText('Working hours (Europe/Paris)'),
            ).not.toBeInTheDocument(),
        );
    },
};

/** A refused call: its own explanation. */
export const RefusedCall: Story = {
    decorators: [withHours(closed)],
    play: async ({ canvas, canvasElement }) => {
        await waitFor(() =>
            expect(canvas.getByTestId('ready')).toHaveTextContent('true'),
        );
        await reportOutsideWorkHours(
            refusal('https://api/chats/c1/calls'),
        ).catch(() => undefined);
        const body = within(canvasElement.ownerDocument.body);
        await expect(
            await body.findByText(
                'Your workspace only allows starting or joining calls during its working hours.',
            ),
        ).toBeInTheDocument();
        await userEvent.click(body.getByRole('button', { name: 'Understood' }));
    },
};
