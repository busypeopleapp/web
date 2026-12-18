import type { ComponentType, ReactNode } from 'react';

import type { NotificationsApi } from '@busypeople/server/client/api';
import { NotificationBell } from '@busypeople/ui/components/notification-bell';
import APIContext from '@busypeople/ui/hooks/api/context';
import apiDefault from '@busypeople/ui/hooks/api/default';
import NotificationsContext from '@busypeople/ui/hooks/notifications/context';
import ReferencesContext from '@busypeople/ui/hooks/references/context';
import referencesDefault from '@busypeople/ui/hooks/references/default';
import WorkspaceContext, {
    type Workspace,
} from '@busypeople/ui/hooks/workspace/context';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';

const markRead = fn(async () => undefined);

const notificationsGet = fn(async () => ({
    data: {
        list: [
            {
                actor: 'u1',
                created_at: new Date().toISOString(),
                data: { block: 'b1', document: 'd1' },
                id: 'n1',
                kind: 'document.mention',
                read_at: null,
            },
            {
                actor: 'u1',
                created_at: new Date().toISOString(),
                data: {},
                id: 'n2',
                // A kind the client doesn't know yet: left out.
                kind: 'review.requested',
                read_at: null,
            },
        ],
    },
}));

const Link = ({
    children,
    className,
    href,
}: {
    children: ReactNode;
    className?: string;
    href: string;
}) => (
    <a className={className} href={href} onClick={(e) => e.preventDefault()}>
        {children}
    </a>
);

const withServices = (Story: ComponentType) => {
    markRead.mockClear();
    return (
        <APIContext.Provider
            value={{
                ...apiDefault,
                notifications: {
                    notificationsGet,
                } as unknown as NotificationsApi,
                ready: true,
            }}
        >
            <WorkspaceContext.Provider
                value={{ ready: true, workspace: { id: 'w1' } as Workspace }}
            >
                <NotificationsContext.Provider
                    value={{
                        markRead,
                        refresh: () => undefined,
                        unread: 2,
                        version: 0,
                    }}
                >
                    <ReferencesContext.Provider
                        value={{
                            ...referencesDefault,
                            active: true,
                            get: ((kind: string) =>
                                kind === 'document'
                                    ? { name: 'Specs' }
                                    : kind === 'member'
                                      ? { first_name: 'Ada' }
                                      : undefined) as typeof referencesDefault.get,
                            href: ((kind: string, id: string) =>
                                kind === 'document'
                                    ? `/docs/${id}`
                                    : null) as typeof referencesDefault.href,
                            linkComponent: Link,
                        }}
                    >
                        <Story />
                    </ReferencesContext.Provider>
                </NotificationsContext.Provider>
            </WorkspaceContext.Provider>
        </APIContext.Provider>
    );
};

const meta: Meta<typeof NotificationBell> = {
    args: { inboxHref: '/inbox' },
    component: NotificationBell,
    decorators: [withServices],
    title: 'UI/NotificationBell',
};

export default meta;
type Story = StoryObj<typeof NotificationBell>;

/**
 * The unread count on the bell; under it, the last notifications (kinds
 * not known left out), each marked read when opened.
 */
export const ListsAndMarksRead: Story = {
    play: async ({ canvas, canvasElement }) => {
        const bell = canvas.getByRole('button', {
            name: '2 unread notifications',
        });
        await expect(bell).toHaveTextContent('2');
        await userEvent.click(bell);

        const body = within(canvasElement.ownerDocument.body);
        const item = await body.findByText('Ada mentioned you in Specs');
        await expect(
            canvasElement.ownerDocument.querySelectorAll(
                '[data-slot="notification-item"]',
            ),
        ).toHaveLength(1);
        await expect(item.closest('a')).toHaveAttribute(
            'href',
            '/docs/d1#block-b1',
        );

        await userEvent.click(item);
        await waitFor(() => expect(markRead).toHaveBeenCalledWith(['n1']));
    },
};

/** "Mark all as read": every notification at once, the panel closed. */
export const MarksAllRead: Story = {
    play: async ({ canvas, canvasElement }) => {
        await userEvent.click(
            canvas.getByRole('button', { name: '2 unread notifications' }),
        );
        const body = within(canvasElement.ownerDocument.body);
        await userEvent.click(
            await body.findByRole('button', { name: 'Mark all as read' }),
        );
        await expect(markRead).toHaveBeenCalledWith();
        await waitFor(() =>
            expect(
                body.queryByRole('button', { name: 'Mark all as read' }),
            ).not.toBeInTheDocument(),
        );
    },
};
