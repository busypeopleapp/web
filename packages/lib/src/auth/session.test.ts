import { openedSession } from '@busypeople/lib/auth/session';
import type { SessionsPostOutput } from '@busypeople/server/client/api';

import { describe, it } from 'vitest';

describe.concurrent('openedSession()', () => {
    it.concurrent('is the session and its user, once open', ({ expect }) => {
        const session = { id: 's1' };
        const user = { id: 'u1' };
        expect(openedSession({ mfa: null, session, user } as never)).toEqual({
            session,
            user,
        });
    });

    it.concurrent('is null while a second factor is asked', ({ expect }) => {
        expect(
            openedSession({
                mfa: { challenge: 'c' },
                session: null,
                user: null,
            } as unknown as SessionsPostOutput),
        ).toBeNull();
    });
});
