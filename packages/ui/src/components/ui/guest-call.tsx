import * as React from 'react';

import { callNames, callPeople } from '@busypeople/lib/chats/calls';
import type { IGuestCall } from '@busypeople/lib/guests/call';
import { Alert, AlertDescription } from '@busypeople/ui/components/alert';
import { Avatar } from '@busypeople/ui/components/avatar';
import { Button } from '@busypeople/ui/components/button';
import type { IBuiltinBackgroundItem } from '@busypeople/ui/components/call-backgrounds';
import { CallView } from '@busypeople/ui/components/call-view';
import {
    Card,
    CardContent,
    CardDescription,
    CardFooter,
    CardHeader,
    CardTitle,
} from '@busypeople/ui/components/card';
import type {
    CallNotice,
    ICallSessionValue,
} from '@busypeople/ui/hooks/calls/context';
import type { GuestCallStep } from '@busypeople/ui/hooks/guests/use-call';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

import { DateTime } from 'luxon';

interface IGuestCallProps {
    backgrounds: IBuiltinBackgroundItem[];
    calls: ICallSessionValue;
    /** Who they are in the call. */
    me: string;
    onGiveUp: () => void;
    onJoin: () => void;
    status: IGuestCall;
    step: GuestCallStep;
    workspace: string;
}

/**
 * A call, for someone outside the workspace: when it opens, waiting for a
 * member, then the call, all over the page and without its chat.
 */
function GuestCall({
    backgrounds,
    calls,
    me,
    onGiveUp,
    onJoin,
    status,
    step,
    workspace,
}: IGuestCallProps) {
    const { __ } = useI18N();
    const { active } = calls;
    const names = active ? callNames(active.call) : null;
    const nameOf = (id: string) => names?.get(id) || __('Someone');
    return (
        <>
            {!active && (
                <Lobby
                    notice={calls.notice}
                    status={status}
                    step={step}
                    workspace={workspace}
                    onGiveUp={onGiveUp}
                    onJoin={onJoin}
                />
            )}
            <div
                className={cn(
                    active && cn('bg-background', 'fixed', 'inset-0', 'z-50'),
                )}
            >
                <CallView
                    avatarOf={(id) => (
                        <Avatar colorKey={id} name={nameOf(id)} size="sm" />
                    )}
                    backgrounds={{ builtins: backgrounds }}
                    calls={calls}
                    layout="page"
                    me={me}
                    nameOf={nameOf}
                    title={__('Call with %s', workspace)}
                />
            </div>
        </>
    );
}

/** Before the call, or after it. */
function Lobby({
    notice,
    onGiveUp,
    onJoin,
    status,
    step,
    workspace,
}: Pick<
    IGuestCallProps,
    'onGiveUp' | 'onJoin' | 'status' | 'step' | 'workspace'
> & { notice: CallNotice | null }) {
    const { __, __n, locale } = useI18N();
    const why = useNoticeText(notice);
    const waiting = step === 'waiting';
    const people = status.call ? callPeople(status.call).length : 0;
    const { text, title } = (() => {
        if (waiting && status.state !== 'open') {
            return {
                text: __(
                    'You join as soon as someone is there. Keep this page open.',
                ),
                title: __('Waiting for someone from %s', workspace),
            };
        }
        switch (status.state) {
            case 'early':
                return {
                    text: status.opens_at
                        ? __(
                              'It opens on %s. This page updates on its own.',
                              DateTime.fromISO(status.opens_at)
                                  .setLocale(locale.luxonCode)
                                  .toLocaleString(DateTime.DATETIME_FULL),
                          )
                        : __(
                              'It opens when the event starts. Come back then, with the same link.',
                          ),
                    title: __('The call isn’t open yet'),
                };
            case 'waiting':
                return {
                    text: __(
                        'Check your camera and microphone now: you join as soon as someone is there.',
                    ),
                    title: __('Nobody from %s is in the call yet', workspace),
                };
            default:
                return {
                    text: __n(
                        '%d person in the call',
                        '%d people in the call',
                        people,
                        people,
                    ),
                    title: __('Call with %s', workspace),
                };
        }
    })();

    return (
        <Card>
            <CardHeader>
                <CardTitle>
                    <h1>{title}</h1>
                </CardTitle>
                <CardDescription role="status">{text}</CardDescription>
            </CardHeader>
            {why && (
                <CardContent>
                    <Alert>
                        <AlertDescription>{why}</AlertDescription>
                    </Alert>
                </CardContent>
            )}
            {(waiting || status.state !== 'early') && (
                <CardFooter>
                    {waiting ? (
                        <Button
                            type="button"
                            variant="outline"
                            onClick={onGiveUp}
                        >
                            {__('Cancel')}
                        </Button>
                    ) : (
                        <Button
                            disabled={step === 'choosing'}
                            type="button"
                            onClick={onJoin}
                        >
                            {status.state === 'open'
                                ? __('Join the call')
                                : __('Get ready')}
                        </Button>
                    )}
                </CardFooter>
            )}
        </Card>
    );
}

/** Why a guest is out of the call, if they didn't leave it. */
function useNoticeText(notice: CallNotice | null): null | string {
    const { __ } = useI18N();
    switch (notice?.kind) {
        case 'ended':
            return __('The call ended.');
        case 'full':
            return __('The call is full. Try again when someone leaves.');
        case 'lost':
            return __('The connection to the call was lost. Join it again.');
        case 'no_server':
            return __(
                'No media server can take the call for now. Try again in a few minutes.',
            );
        case 'quota':
        case 'refused':
            return __('The call could not be joined.');
        case 'replaced':
            return __('You joined the call from another tab or window.');
        case 'revoked':
            return __('You are no longer in the call');
        default:
            return null;
    }
}

export { GuestCall };
