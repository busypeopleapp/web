import { readEndReason } from '@busypeople/lib/chats/calls';
import {
    getServiceError,
    getServiceErrorCode,
} from '@busypeople/lib/error/service.error';
import type { CallNotice } from '@busypeople/ui/hooks/calls/context';

/**
 * Why joining failed, to say: the quota, no media server to carry the call
 * for now, or the server's message.
 */
export function callRefusal(err: unknown): CallNotice {
    switch (getServiceErrorCode(err)) {
        case 'NoMediaServer':
            return { kind: 'no_server' };
        case 'PlanQuota':
            return { kind: 'quota' };
        default:
            return {
                kind: 'refused',
                message: getServiceError(err)?.message ?? '',
            };
    }
}

/**
 * What to tell the user when their call ended: the quota, or someone else
 * ending it for everyone, or it going on too long; nothing when everyone
 * left or they ended it themselves. `ofEvent`: a calendar event's call,
 * ended by its organizer or a change of the event rather than an admin.
 */
export function callEndNotice(
    reason: unknown,
    by: null | string | undefined,
    me: string | undefined,
    ofEvent = false,
): CallNotice | null {
    switch (readEndReason(reason)) {
        case 'quota':
            return { kind: 'quota' };
        case 'expired':
            return { kind: 'ended', reason: 'expired' };
        case 'admin':
        case 'initiator':
            if (ofEvent && readEndReason(reason) === 'admin') {
                return { kind: 'ended', reason: 'event' };
            }
            return by && by === me
                ? null
                : {
                      by: by ?? undefined,
                      kind: 'ended',
                      reason: readEndReason(reason) as 'admin' | 'initiator',
                  };
        default:
            return null;
    }
}
