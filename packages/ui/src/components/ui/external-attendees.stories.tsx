import * as React from 'react';

import {
    callJoiners,
    chooseJoiner,
} from '@busypeople/lib/calendars/event-call';
import { splitEmails } from '@busypeople/lib/guests/emails';
import type {
    CalendarsExternalAttendeeOutput,
    WorkspacesApi,
    WorkspacesWorkspaceMemberOutput,
} from '@busypeople/server/client/api';
import { ExternalAttendeesField } from '@busypeople/ui/components/external-attendees';
import { Label } from '@busypeople/ui/components/label';
import APIContext from '@busypeople/ui/hooks/api/context';
import apiDefault from '@busypeople/ui/hooks/api/default';
import WorkspaceContext, {
    type Workspace,
} from '@busypeople/ui/hooks/workspace/context';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, within } from 'storybook/test';

const ada = {
    email: 'Ada@acme.example',
    first_name: 'Ada',
    last_name: 'Lovelace',
    user_id: 'u-ada',
} as WorkspacesWorkspaceMemberOutput;

const answered: CalendarsExternalAttendeeOutput[] = [
    {
        answer: 'accepted',
        answered_at: '2026-12-15T10:00:00Z',
        can_join_call: null,
        comment: 'I will be ten minutes late.',
        email: 'noah@client.example',
        id: 'x1',
        joins_call: false,
    },
    {
        answer: 'needs_action',
        can_join_call: null,
        email: 'lena@client.example',
        id: 'x2',
        joins_call: false,
    },
];

const membersGet = fn();
const inviteMember = fn();
const submitted = fn();

interface IArgs {
    attendees: CalendarsExternalAttendeeOutput[];
    canInvite: boolean;
    /** The event has a call, with guest access or not. */
    guestAccess?: boolean;
}

/** The field in a form, as the event's: Enter would send it. */
const Harness = ({ attendees, canInvite, guestAccess }: IArgs) => {
    const [joiners, setJoiners] = React.useState<null | string[]>(null);
    const [draft, setDraft] = React.useState('');
    const [emails, setEmails] = React.useState(() =>
        attendees.map((a) => a.email),
    );
    const remove = (email: string) =>
        setEmails((list) => list.filter((e) => e !== email));
    return (
        <APIContext.Provider
            value={{
                ...apiDefault,
                ready: true,
                workspaces: {
                    workspacesMembersGet: membersGet,
                } as unknown as WorkspacesApi,
            }}
        >
            <WorkspaceContext.Provider
                value={{
                    ready: true,
                    workspace: { id: 'w1', name: 'Acme' } as Workspace,
                }}
            >
                <form
                    style={{ maxWidth: 480 }}
                    onSubmit={(e) => {
                        e.preventDefault();
                        submitted();
                    }}
                >
                    <Label htmlFor="external">Invite by email</Label>
                    <ExternalAttendeesField
                        attendees={attendees}
                        canInvite={canInvite}
                        draft={draft}
                        emails={emails}
                        id="external"
                        joiners={
                            guestAccess === undefined
                                ? undefined
                                : {
                                      allowed: guestAccess,
                                      chosen: !!joiners,
                                      emails: callJoiners(emails, joiners),
                                      onChange: (email, joins) =>
                                          setJoiners(
                                              chooseJoiner(
                                                  emails,
                                                  joiners,
                                                  email,
                                                  joins,
                                              ),
                                          ),
                                  }
                        }
                        onAdd={() => {
                            setEmails((list) => [
                                ...new Set([...list, ...splitEmails(draft)]),
                            ]);
                            setDraft('');
                        }}
                        onDraftChange={setDraft}
                        onInviteMember={(email, member) => {
                            remove(email);
                            inviteMember(member.user_id);
                        }}
                        onRemove={remove}
                    />
                </form>
            </WorkspaceContext.Provider>
        </APIContext.Provider>
    );
};

const meta: Meta<typeof Harness> = {
    args: { attendees: answered, canInvite: true },
    beforeEach: () => {
        inviteMember.mockReset();
        submitted.mockReset();
        membersGet.mockReset();
        membersGet.mockImplementation(
            (_workspace: string, _range: string, text: string) =>
                Promise.resolve({
                    data: {
                        list: ada.email.toLowerCase().includes(text)
                            ? [ada]
                            : [],
                    },
                }),
        );
    },
    component: Harness,
    title: 'UI/ExternalAttendees',
};

export default meta;
type Story = StoryObj<typeof Harness>;

/** Each with their answer and comment, marked as external. */
export const Answers: Story = {
    play: async ({ canvas }) => {
        const noah = within(
            canvas.getByRole('listitem', { name: 'noah@client.example' }),
        );
        await expect(noah.getByText('External')).toBeVisible();
        await expect(noah.getByText('Accepted')).toBeVisible();
        await expect(
            noah.getByText('I will be ten minutes late.'),
        ).toBeVisible();
        await expect(
            within(
                canvas.getByRole('listitem', { name: 'lena@client.example' }),
            ).getByText('No answer yet'),
        ).toBeVisible();
        // Invited already: not looked up.
        await expect(membersGet).not.toHaveBeenCalled();
    },
};

/** Several addresses at once, with Enter: the form isn't sent. */
export const AddsAndRemoves: Story = {
    args: { attendees: [] },
    play: async ({ canvas }) => {
        const field = canvas.getByLabelText('Invite by email');
        await expect(
            canvas.getByRole('button', { name: 'Add' }),
        ).toBeDisabled();
        await userEvent.type(
            field,
            'Joe@client.example, zoe@client.example{Enter}',
        );
        await expect(canvas.getAllByRole('listitem')).toHaveLength(2);
        await expect(field).toHaveValue('');
        await expect(submitted).not.toHaveBeenCalled();
        await userEvent.click(
            canvas.getByRole('button', { name: 'Remove joe@client.example' }),
        );
        await expect(canvas.getAllByRole('listitem')).toHaveLength(1);
    },
};

/** A member's address: said so, and invited as a member instead. */
export const MemberAddress: Story = {
    args: { attendees: [] },
    play: async ({ canvas }) => {
        await userEvent.type(
            canvas.getByLabelText('Invite by email'),
            'ada@acme.example{Enter}',
        );
        await expect(
            await canvas.findByText(/is a member of this workspace/),
        ).toBeVisible();
        await userEvent.click(
            canvas.getByRole('button', { name: 'Invite as a member' }),
        );
        await expect(inviteMember).toHaveBeenCalledWith('u-ada');
        await expect(canvas.queryByRole('listitem')).toBeNull();
    },
};

/** No mailing: those invited stay listed, nobody is added. */
export const WithoutMailing: Story = {
    args: { canInvite: false },
    play: async ({ canvas }) => {
        await expect(canvas.queryByRole('textbox')).toBeNull();
        await expect(canvas.getAllByRole('listitem')).toHaveLength(2);
    },
};

/** An event with a call: all join by default; a sixth, nobody until chosen. */
export const WhoJoins: Story = {
    args: { attendees: [], guestAccess: true },
    play: async ({ canvas }) => {
        const add = (text: string) =>
            userEvent.type(
                canvas.getByLabelText('Invite by email'),
                `${text}{Enter}`,
            );
        const box = (name: string) =>
            canvas.getByRole('checkbox', {
                name: `${name}@c.example can join the call`,
            });
        await add('a@c.example b@c.example c@c.example');
        await expect(box('a')).toBeChecked();
        await add('d@c.example e@c.example f@c.example');
        await expect(box('a')).not.toBeChecked();
        await expect(
            canvas.getByText(/^Choose who can join the call: 5 people/),
        ).toBeVisible();
        for (const name of ['a', 'b', 'c', 'd', 'e']) {
            await userEvent.click(box(name));
        }
        // No sixth, until someone else is left out.
        await expect(box('f')).toBeDisabled();
        await userEvent.click(box('a'));
        await expect(box('f')).toBeEnabled();
        await expect(canvas.queryByText(/^Choose who can join/)).toBeNull();
    },
};

/** A call, but no guest access: they only answer, and it's said. */
export const WithoutGuestAccess: Story = {
    args: { guestAccess: false },
    play: async ({ canvas }) => {
        await expect(
            canvas.getByText(/^They can answer, but not join the call/),
        ).toBeVisible();
        await expect(canvas.queryByRole('checkbox')).toBeNull();
    },
};
