import { createRoot, type Root } from 'react-dom/client';
import { createMemoryRouter, Navigate, RouterProvider } from 'react-router';

import { referenceHref } from '@busypeople/app/layouts/reference-href';
import { RouterLink } from '@busypeople/app/layouts/router-link';
import { useOverdueReminders } from '@busypeople/app/layouts/use-overdue-reminders';
import Reminders from '@busypeople/app/pages/workspace/reminders/index';
import type {
    ChatsChatOutput as Chat,
    DocumentsReminderOutput as Reminder,
    DocumentsResolveInput,
} from '@busypeople/server/client/api';
import { TooltipProvider } from '@busypeople/ui/components/tooltip';
import APIContext, { type IAPIValue } from '@busypeople/ui/hooks/api/context';
import apiDefault from '@busypeople/ui/hooks/api/default';
import AuthContext, {
    type IAuthValue,
} from '@busypeople/ui/hooks/auth/context';
import authDefault from '@busypeople/ui/hooks/auth/default';
import ChatsContext from '@busypeople/ui/hooks/chats/context';
import chatsDefault from '@busypeople/ui/hooks/chats/default';
import ReferencesProvider from '@busypeople/ui/hooks/references/provider';
import WorkspaceContext, {
    type Workspace,
} from '@busypeople/ui/hooks/workspace/context';

import { toast, Toaster } from 'sonner';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';

const ZONE = 'Europe/Paris';

const reminder = (changes: Partial<Reminder> = {}): Reminder => ({
    block: null,
    chat: null,
    chat_name: null,
    created_by: 'me',
    date: '2099-12-03',
    description: 'About the quote\nand the dates',
    disabled: false,
    disabled_at: null,
    document: null,
    document_name: null,
    done: false,
    done_at: null,
    due_at: '2099-12-03T09:00:00Z',
    id: 'r1',
    message: null,
    note: 'Call Ann',
    sent: false,
    sent_at: null,
    source: 'note',
    time: '10:00',
    user: 'me',
    zone: ZONE,
    ...changes,
});

/** What an older server says: it knows no description. */
const older = () =>
    ({ ...reminder(), description: undefined }) as unknown as Reminder;

const failure = (status: number) =>
    Object.assign(new Error(`status ${status}`), {
        response: {
            status,
            // An unknown method isn't answered by the API itself.
            ...(status === 404
                ? { data: { message: 'Not found', type: 'NotFound' } }
                : {}),
        },
    });

/** What the server says of documents without a name of their own. */
const DOCUMENTS: Record<string, object> = {
    comment: {
        comment: { document: 'specs', thread: 't1' },
        profile: 'comment',
    },
    milestone: { profile: 'milestone_description' },
    old: { profile: 'comment' },
    specs: { name: 'Specs', profile: 'page' },
    task: { profile: 'task_description' },
    'task-comment': {
        comment: { task: 'k1', thread: 't2' },
        profile: 'comment',
    },
};

/** The overdue ones, counted as in the app's menu. */
function Badge() {
    useOverdueReminders();
    return null;
}

let root: Root;
let container: HTMLElement;

beforeEach(() => {
    container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
});
afterEach(() => {
    toast.dismiss();
    root.unmount();
    container.remove();
});

function show(at: string, upcoming: Reminder[], old = false) {
    const server = { upcoming };
    const patch = vi.fn((_: string, id: string, input: Partial<Reminder>) => {
        server.upcoming = server.upcoming.map((r) =>
            r.id === id ? { ...r, ...input } : r,
        );
        return Promise.resolve({ data: server.upcoming[0] });
    });
    const post = vi.fn((_: string, _input: unknown) =>
        Promise.resolve({ data: reminder() }),
    );
    const count = vi.fn(() => Promise.resolve({ data: { count: 0 } }));
    const resolve = vi.fn((_: string, input: DocumentsResolveInput) =>
        Promise.resolve({
            data: {
                documents: Object.fromEntries(
                    input.references
                        .filter((r) => r.kind === 'document')
                        .map((r) => [r.id, DOCUMENTS[r.id]]),
                ),
                tasks: { k1: { name: 'Ship it', number: 42 } },
            },
        }),
    );
    const api = {
        ...apiDefault,
        documents: {
            ...apiDefault.documents,
            documentsRemindersCountGet: count,
            documentsRemindersGet: (_: string, __: string, state: string) => {
                // As the server does: those turned off apart.
                const list = server.upcoming.filter((r) =>
                    state === 'upcoming'
                        ? !r.disabled
                        : state === 'disabled' && r.disabled,
                );
                return Promise.resolve({
                    data: { list },
                    headers: { 'content-range': `items 0-49/${list.length}` },
                });
            },
            documentsRemindersPost: post,
            documentsRemindersReminderIdGet: (_: string, id: string) => {
                const found = server.upcoming.find((r) => r.id === id);
                if (old) return Promise.reject(failure(405));
                return found
                    ? Promise.resolve({ data: found })
                    : Promise.reject(failure(404));
            },
            documentsRemindersReminderIdPatch: patch,
            documentsResolvePost: resolve,
        },
        ready: true,
    } as unknown as IAPIValue;
    const router = createMemoryRouter(
        [
            { element: <Reminders />, path: '/reminders/:reminderId?' },
            { element: <Navigate to="/reminders" />, path: '*' },
        ],
        { initialEntries: [at] },
    );
    root.render(
        <APIContext.Provider value={api}>
            <AuthContext.Provider
                value={
                    {
                        ...authDefault,
                        ready: true,
                        user: { id: 'me', time_zone: ZONE },
                    } as IAuthValue
                }
            >
                <WorkspaceContext.Provider
                    value={{
                        ready: true,
                        workspace: { id: 'w1' } as Workspace,
                    }}
                >
                    <ChatsContext.Provider
                        value={{
                            ...chatsDefault,
                            chats: new Map([
                                [
                                    'private',
                                    {
                                        id: 'private',
                                        kind: 'group',
                                        members_count: 3,
                                        visibility: 'private',
                                    } as Chat,
                                ],
                            ]),
                            ready: true,
                        }}
                    >
                        <TooltipProvider>
                            <Toaster />
                            <Badge />
                            <ReferencesProvider
                                href={referenceHref}
                                linkComponent={RouterLink}
                            >
                                <RouterProvider router={router} />
                            </ReferencesProvider>
                        </TooltipProvider>
                    </ChatsContext.Provider>
                </WorkspaceContext.Provider>
            </AuthContext.Provider>
        </APIContext.Provider>,
    );
    return {
        count,
        /** No longer the user's to see, as the server then answers. */
        lose: () => {
            server.upcoming = [];
            patch.mockImplementation(() => Promise.reject(failure(404)));
        },
        patch,
        path: () =>
            router.state.location.pathname + router.state.location.search,
        post,
        resolve,
    };
}

const row = () => page.getByRole('link', { name: /Call Ann/ });
const dialog = (name: string) => page.getByRole('dialog', { name });
const LIST = '/reminders?state=upcoming';

describe('The reminders page', () => {
    it('opens one at its own address, then goes back to its row', async () => {
        const app = show(LIST, [reminder()]);
        await expect.element(row().getByText(/and the dates/)).toBeVisible();
        await expect
            .element(page.getByText(/A reminder set on its own/))
            .not.toBeInTheDocument();
        await row().click();
        await expect.element(dialog('Call Ann')).toBeVisible();
        expect(app.path()).toBe('/reminders/r1?state=upcoming');
        await userEvent.keyboard('{Escape}');
        await expect.element(dialog('Call Ann')).not.toBeInTheDocument();
        expect(app.path()).toBe(LIST);
        await expect.element(row()).toHaveFocus();
    });

    it('opens one from a link, in another tab than its own', async () => {
        const app = show('/reminders/r1', [reminder()]);
        await expect.element(dialog('Call Ann')).toBeVisible();
        await page.getByRole('button', { name: 'Close' }).click();
        await expect.poll(app.path).toBe('/reminders');
    });

    it('says when it no longer exists', async () => {
        show('/reminders/gone', []);
        await expect
            .element(page.getByText(/This reminder no longer exists/))
            .toBeVisible();
    });

    it('edits its title only, and shows it changed', async () => {
        const app = show('/reminders/r1?state=upcoming', [reminder()]);
        await page.getByRole('button', { name: 'Edit' }).click();
        const form = dialog('Edit the reminder');
        await expect.element(form).toBeVisible();
        const title = form.getByRole('textbox', { name: 'Title' });
        await expect.element(title).toHaveValue('Call Ann');
        await title.fill('Call Bob');
        await form.getByRole('button', { name: 'Save' }).click();
        await expect.element(dialog('Call Bob')).toBeVisible();
        expect(app.patch.mock.calls).toEqual([
            ['w1', 'r1', { note: 'Call Bob' }],
        ]);
    });

    it('refuses a title over 140 characters', async () => {
        const app = show('/reminders/r1?state=upcoming', [reminder()]);
        await page.getByRole('button', { name: 'Edit' }).click();
        const form = dialog('Edit the reminder');
        const title = form.getByRole('textbox', { name: 'Title' });
        await title.fill('x'.repeat(141));
        await form.getByRole('button', { name: 'Save' }).click();
        await expect.element(title).toHaveAttribute('aria-invalid', 'true');
        expect(app.patch).not.toHaveBeenCalled();
    });

    it('edits the date only in a private chat', async () => {
        show('/reminders/r1?state=upcoming', [
            reminder({
                chat: 'private',
                description: null,
                note: null,
                source: 'chat',
            }),
        ]);
        await page.getByRole('button', { name: 'Edit' }).click();
        const form = dialog('Edit the reminder');
        await expect.element(form).toBeVisible();
        expect(form.getByRole('textbox', { name: 'Title' }).query()).toBeNull();
        expect(
            form.getByRole('textbox', { name: 'Description' }).query(),
        ).toBeNull();
    });

    it('marks it done from its details', async () => {
        const app = show(LIST, [reminder()]);
        await row().click();
        await dialog('Call Ann')
            .getByRole('button', { name: 'Mark as done' })
            .click();
        await expect.poll(app.path).toBe(LIST);
        expect(app.patch.mock.calls).toEqual([['w1', 'r1', { done: true }]]);
    });

    it('keeps one without a notification, and turns it back on', async () => {
        const app = show(LIST, [
            reminder(),
            reminder({
                due_at: '2099-12-04T09:00:00Z',
                id: 'r2',
                note: 'Call Bob',
            }),
        ]);
        const titles = () =>
            [
                ...document.querySelectorAll(
                    '[data-slot="reminder"]:not([data-leaving]) [data-slot="reminder-title"]',
                ),
            ].map((e) => e.textContent);
        await row().click();
        const details = dialog('Call Ann');
        await details.getByRole('button', { name: 'Don’t remind me' }).click();
        // Still open, and said.
        const again = details.getByRole('button', { name: 'Remind me' });
        await expect.element(again).toHaveFocus();
        await expect
            .element(details.getByText('No notification'))
            .toBeVisible();
        await userEvent.keyboard('{Escape}');
        await expect.element(details).not.toBeInTheDocument();
        // In a section of its own, closed, which has the focus.
        const section = page.getByRole('button', {
            name: 'Without notification (1)',
        });
        await expect.element(section).toHaveFocus();
        await expect.element(section).toHaveAttribute('aria-expanded', 'false');
        await expect.poll(titles).toEqual(['Call Bob']);
        await userEvent.keyboard('{Enter}');
        await expect.poll(titles).toEqual(['Call Bob', 'Call Ann']);

        // Back at its place, by its time, the focus with it.
        await page
            .getByRole('button', { exact: true, name: 'Remind me' })
            .click();
        await expect.poll(titles).toEqual(['Call Ann', 'Call Bob']);
        await expect.element(section).not.toBeInTheDocument();
        await expect.element(row()).toHaveFocus();
        expect(app.patch.mock.calls).toEqual([
            ['w1', 'r1', { disabled: true }],
            ['w1', 'r1', { disabled: false }],
        ]);
    });

    it('says none is coming, above those without a notification', async () => {
        show(LIST, [
            reminder({ disabled: true }),
            reminder({
                disabled: true,
                due_at: '2020-12-03T09:00:00Z',
                id: 'past',
            }),
        ]);
        await expect
            .element(page.getByText(/No upcoming reminder/))
            .toBeVisible();
        // Only those still to come.
        await expect
            .element(page.getByRole('button', { name: /^Without/ }))
            .toHaveTextContent('Without notification (1)');
    });

    it('names no page for a date in a comment', async () => {
        show(LIST, [
            reminder({
                description: null,
                document: 'd1',
                document_name: '',
                note: null,
                source: 'mention',
            }),
        ]);
        await expect
            .element(page.getByText('A date you asked to be reminded of'))
            .toBeVisible();
        expect(page.getByText(/in Untitled/).query()).toBeNull();
    });

    it('says what has no name of its own, all asked at once', async () => {
        const app = show(
            LIST,
            ['comment', 'task-comment', 'old', 'task', 'milestone'].map(
                (document, i) =>
                    reminder({
                        description: null,
                        document,
                        document_name: '',
                        due_at: `2099-12-0${i + 1}T09:00:00Z`,
                        id: document,
                        note: null,
                        source: 'mention',
                    }),
            ),
        );
        const titles = () =>
            [...document.querySelectorAll('[data-slot="reminder-title"]')].map(
                (e) => e.textContent,
            );
        await expect
            .poll(titles)
            .toEqual([
                'A comment in Specs',
                'A comment on #42 Ship it',
                'A comment',
                'A task description',
                'A milestone description',
            ]);
        // The documents, then what the comments are on.
        expect(app.resolve).toHaveBeenCalledTimes(2);
        await page.getByRole('link', { name: /A comment in Specs/ }).click();
        await expect
            .element(
                dialog('A comment in Specs').getByRole('link', {
                    name: 'A comment in Specs',
                }),
            )
            .toHaveAttribute('href', '/docs/specs?thread=t1');
    });

    for (const [what, act] of [
        [
            'marking it done',
            () => page.getByRole('button', { name: 'Mark as done' }).click(),
        ],
        [
            'turning it off',
            () => page.getByRole('button', { name: 'Don’t remind me' }).click(),
        ],
        [
            'editing it',
            async () => {
                await page.getByRole('button', { name: 'Edit' }).click();
                const form = dialog('Edit the reminder');
                await form
                    .getByRole('textbox', { name: 'Title' })
                    .fill('Call Bob');
                await form.getByRole('button', { name: 'Save' }).click();
                await expect.element(form).not.toBeInTheDocument();
            },
        ],
    ] as const) {
        it(`says it is no longer available when ${what}`, async () => {
            const app = show('/reminders/r1?state=upcoming', [reminder()]);
            await expect.element(dialog('Call Ann')).toBeVisible();
            await expect.poll(() => app.count.mock.calls.length).toBe(1);
            app.lose();
            await act();
            await expect
                .element(
                    page.getByText('This reminder is no longer available.'),
                )
                .toBeVisible();
            // The list and the badge, read again.
            await expect.poll(() => app.count.mock.calls.length).toBe(2);
            await expect
                .element(page.getByText(/No upcoming reminder/))
                .toBeInTheDocument();
        });
    }

    it('works with a server without descriptions', async () => {
        show(LIST, [older()], true);
        await row().click();
        await expect.element(dialog('Call Ann')).toBeVisible();
        expect(page.getByRole('button', { name: 'Edit' }).query()).toBeNull();
    });
});
