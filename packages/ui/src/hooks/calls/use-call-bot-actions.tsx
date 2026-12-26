import * as React from 'react';

import type { ICallBot } from '@busypeople/lib/chats/call-bots';
import {
    getServiceError,
    getServiceErrorCode,
} from '@busypeople/lib/error/service.error';
import type {
    IBotInvitation,
    ICallPlace,
} from '@busypeople/ui/hooks/calls/context';
import useCalls from '@busypeople/ui/hooks/calls/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';

import { toast } from 'sonner';

/** Says why a bot couldn't be invited or removed. */
export function useCallBotFailure(): (err: unknown) => string {
    const { __ } = useI18N();
    return React.useCallback(
        (err: unknown) => {
            switch (getServiceErrorCode(err)) {
                case 'BotAlreadyInCall':
                    return __(
                        'This call has a bot already. Remove it to invite another one.',
                    );
                case 'BotCannotJoinCalls':
                    return __('This bot can’t join calls.');
                case 'BotNotAllowedInThisCall':
                    return __(
                        'Bots can’t join this call. They can join those of channels, topics and events.',
                    );
                case 'NoMediaServer':
                    return __(
                        'No media server can take the call for now. Try again in a few minutes.',
                    );
                case 'NotAllowedToManageBot':
                    return __(
                        'You are not allowed to invite or remove a bot in this call.',
                    );
                default:
                    return (
                        getServiceError(err)?.message ||
                        __('It didn’t work. Try again.')
                    );
            }
        },
        [__],
    );
}

/**
 * Inviting a bot to a call and removing it, with what is said of it. The
 * call's own `can_invite_bot` and `can_remove_bot` say who may.
 */
export default function useCallBotActions() {
    const { __ } = useI18N();
    const { inviteBot, removeBot } = useCalls();
    const failure = useCallBotFailure();

    /** Invites it (`name`, as said); rejects when it can't. */
    const invite = React.useCallback(
        async (
            place: ICallPlace,
            callId: string,
            name: string,
            invitation: IBotInvitation,
        ) => {
            const { projectHidden } = await inviteBot(
                place,
                callId,
                invitation,
            );
            if (projectHidden) {
                toast.warning(
                    __(
                        '%s was invited, but it doesn’t see the project: it wasn’t told of it.',
                        name,
                    ),
                );
            }
        },
        [__, inviteBot],
    );

    /** Removes it, or its invitation; `false`: it couldn't, and that is said. */
    const remove = React.useCallback(
        async (place: ICallPlace, callId: string, bot: ICallBot) => {
            try {
                await removeBot(place, callId, bot.id);
                return true;
            } catch (err) {
                toast.error(failure(err));
                return false;
            }
        },
        [failure, removeBot],
    );

    return { failure, invite, remove };
}
