import type { ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router';

import { UserInvitation } from '@busypeople/app/pages/admin/users/invitation';
import { MemberInspector } from '@busypeople/app/pages/workspace/members/inspector';
import type { WorkspacesWorkspaceMemberOutput } from '@busypeople/server/client/api';
import APIContext, { type IAPIValue } from '@busypeople/ui/hooks/api/context';
import apiDefault from '@busypeople/ui/hooks/api/default';
import AuthContext, {
    type IAuthValue,
} from '@busypeople/ui/hooks/auth/context';
import authDefault from '@busypeople/ui/hooks/auth/default';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';

const EMAIL = 'ada@example.com';
/** The server's message, in the time zone it knows. */
const DETAIL =
    'an invitation can be sent once an hour: next one from December 23, 2026 08:19:21pm (UTC)';

const member: WorkspacesWorkspaceMemberOutput = {
    account: 'pending',
    email: EMAIL,
    first_name: 'Ada',
    is_admin: false,
    kind: 'person',
    last_name: 'Lovelace',
    picture: null,
    position: null,
    removed: false,
    since: '2026-12-23T19:19:21Z',
    time_zone: null,
    user_id: 'u1',
};

/** The two places that send an invitation again. */
const PLACES: [string, ReactNode][] = [
    [
        'the members of a workspace',
        <MemberInspector
            key="members"
            member={member}
            self={false}
            onChanged={() => undefined}
        />,
    ],
    [
        'the administration of the instance',
        <UserInvitation
            email={EMAIL}
            key="admin"
            userId="u1"
            workspace={{ id: 'w1', name: 'Acme' }}
            onAccepted={() => undefined}
        />,
    ],
];

let root: null | Root = null;
let host: HTMLElement | null = null;

/** Sends the invitation again, refused; `zone`: of the admin's profile. */
async function resend(
    place: ReactNode,
    data?: { retry_in: number },
    zone: null | string = null,
) {
    const refuse = () =>
        Promise.reject(
            Object.assign(new Error('429'), {
                response: {
                    data: {
                        data,
                        details: [DETAIL],
                        message: 'Too many requests',
                        type: 'RateLimit',
                    },
                    status: 429,
                },
            }),
        );
    const api = {
        ...apiDefault,
        workspaces: {
            workspacesAdminIdMembersUserIdInvitationPost: refuse,
            workspacesMembersUserIdInvitationPost: refuse,
        },
    } as unknown as IAPIValue;
    const auth = { ...authDefault, user: { time_zone: zone } } as IAuthValue;
    host = document.createElement('div');
    document.body.append(host);
    root = createRoot(host);
    root.render(
        <MemoryRouter>
            <APIContext.Provider value={api}>
                <AuthContext.Provider value={auth}>
                    {place}
                </AuthContext.Provider>
            </APIContext.Provider>
        </MemoryRouter>,
    );
    await page.getByRole('button', { name: 'Resend invitation' }).click();
    return page.getByRole('alert');
}

beforeEach(() => {
    vi.useFakeTimers({
        now: new Date('2026-12-23T19:30:00Z'),
        toFake: ['Date'],
    });
});

afterEach(() => {
    vi.useRealTimers();
    root?.unmount();
    host?.remove();
    root = null;
    host = null;
});

describe.each(PLACES)(
    'an invitation sent again too soon, in %s',
    (_, place) => {
        // 20:19:21 UTC, up to the next minute.
        const data = { retry_in: 2961 };

        it('says when on the device’s clock', async () => {
            await expect
                .element(await resend(place, data))
                .toHaveTextContent(
                    'An invitation can be sent once an hour: next one from 1:50 AM.',
                );
        });

        it('says when in the time zone of the profile', async () => {
            await expect
                .element(await resend(place, data, 'Asia/Tokyo'))
                .toHaveTextContent(
                    'An invitation can be sent once an hour: next one from 5:20 AM.',
                );
        });

        it('keeps the message of a server that doesn’t tell the wait', async () => {
            await expect
                .element(await resend(place))
                .toHaveTextContent(`A${DETAIL.slice(1)}`);
        });
    },
);
