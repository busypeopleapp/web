import {
    sessionEndReason,
    shownEndReason,
} from '@busypeople/lib/auth/session-end';

import { describe, it } from 'vitest';

describe.concurrent('@busypeople/lib/auth/session-end', () => {
    it.concurrent('keeps a known reason', ({ expect }) => {
        for (const reason of [
            'account_deactivated',
            'ended_by_admin',
            'ended_elsewhere',
            'expired',
            'password_changed',
            'password_reset',
            'signed_out',
        ]) {
            expect(sessionEndReason(reason)).toBe(reason);
        }
    });

    it.concurrent('reads an empty one as expired', ({ expect }) => {
        expect(sessionEndReason(undefined)).toBe('expired');
        expect(sessionEndReason(null)).toBe('expired');
        expect(sessionEndReason('')).toBe('expired');
    });

    it.concurrent('reads an unknown one as a sign-out', ({ expect }) => {
        expect(sessionEndReason('revoked_by_robot')).toBe('signed_out');
    });

    it.concurrent('says nothing for a sign-out', ({ expect }) => {
        expect(shownEndReason('signed_out')).toBeUndefined();
        expect(shownEndReason('ended_elsewhere')).toBe('ended_elsewhere');
        expect(shownEndReason('expired')).toBe('expired');
    });
});
