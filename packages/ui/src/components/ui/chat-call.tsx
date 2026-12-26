import {
    formatCallDuration,
    type ICallPayload,
} from '@busypeople/lib/chats/calls';
import { Button } from '@busypeople/ui/components/button';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useWorkspaceState from '@busypeople/ui/hooks/workspace/use-state';
import { cn } from '@busypeople/ui/lib/utils';

import { Phone, PhoneMissed, PhoneOff, Video } from 'lucide-react';

/**
 * A call message: the call going on (with Join), or how it went (its
 * length and how many took part, missed, declined, cut off) and why it
 * ended, when someone or the quota ended it.
 */
export function ChatCallMessage({
    bots = [],
    endedBy,
    joinBlocked,
    onJoin,
    payload,
}: {
    /** The names of the bots that took part (`payload.bots`). */
    bots?: string[];
    /** The name of who ended it (`payload.ended_by`), when known. */
    endedBy?: string;
    /** Why it can't be joined right now: Join is disabled, saying it. */
    joinBlocked?: string;
    /** Joins the call going on; absent once over, or already in it. */
    onJoin?: () => void;
    payload: ICallPayload;
}) {
    const { __, __n, locale } = useI18N();
    // A read-only workspace: the call shows, it can't be joined.
    const { readOnly } = useWorkspaceState();
    const blocked = readOnly ? __('This workspace is read-only.') : joinBlocked;
    const video = payload.kind === 'video';
    const guests = payload.guests ?? 0;
    const people = (payload.people?.length ?? 0) + guests;

    const [Icon, text, alert] = (() => {
        switch (payload.state) {
            case 'ongoing':
                return [
                    video ? Video : Phone,
                    video
                        ? __('Video call in progress')
                        : __('Call in progress'),
                    false,
                ] as const;
            case 'missed':
                return [
                    PhoneMissed,
                    video ? __('Missed video call') : __('Missed call'),
                    true,
                ] as const;
            case 'declined':
                return [PhoneOff, __('Call declined'), false] as const;
            case 'expired':
                return [
                    PhoneOff,
                    __('Call ended after 12 hours'),
                    false,
                ] as const;
            default:
                return [
                    video ? Video : Phone,
                    [
                        video ? __('Video call') : __('Call'),
                        payload.duration_s != null
                            ? formatCallDuration(payload.duration_s)
                            : null,
                        people
                            ? __n('%d person', '%d people', people, people)
                            : null,
                        guests
                            ? __n('%d external', '%d external', guests, guests)
                            : null,
                    ]
                        .filter(Boolean)
                        .join(' · '),
                    false,
                ] as const;
        }
    })();

    // Why it ended, when not just everyone leaving.
    const why =
        payload.state === 'initiator'
            ? endedBy
                ? __('Ended by %s for everyone', endedBy)
                : __('Ended for everyone by who started it')
            : payload.state === 'admin'
              ? endedBy
                  ? __('Ended by %s (admin)', endedBy)
                  : __('Ended by an admin')
              : payload.state === 'quota'
                ? __('Monthly call hours used up')
                : null;

    return (
        <div
            className={cn(
                'border',
                'flex',
                'gap-3',
                'items-center',
                'max-w-sm',
                'px-3',
                'py-2',
                'rounded-md',
            )}
            data-slot="chat-call"
        >
            <Icon
                className={cn(
                    'shrink-0',
                    'size-4',
                    alert ? 'text-destructive' : 'text-muted-foreground',
                )}
            />
            <span className={cn('flex', 'flex-1', 'flex-col', 'text-sm')}>
                {text}
                {bots.length > 0 && (
                    <span
                        className={cn(
                            'text-muted-foreground',
                            'text-xs',
                            'wrap-anywhere',
                        )}
                    >
                        {__(
                            'With the bot %s',
                            new Intl.ListFormat(locale.luxonCode).format(bots),
                        )}
                    </span>
                )}
                {why && (
                    <span
                        className={cn(
                            'text-xs',
                            payload.state === 'quota'
                                ? 'text-destructive'
                                : 'text-muted-foreground',
                        )}
                    >
                        {why}
                    </span>
                )}
            </span>
            {payload.state === 'ongoing' && onJoin && (
                <span title={blocked}>
                    <Button
                        disabled={!!blocked}
                        size="sm"
                        type="button"
                        onClick={onJoin}
                    >
                        {__('Join')}
                    </Button>
                </span>
            )}
        </div>
    );
}
