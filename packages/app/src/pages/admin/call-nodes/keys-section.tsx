import { useState } from 'react';

import { unreachableFor } from '@busypeople/app/pages/admin/call-nodes/nodes';
import { describeError } from '@busypeople/lib/error/describe';
import { getServiceError } from '@busypeople/lib/error/service.error';
import {
    DATETIME_FULL,
    formatDateTimeLocalized,
} from '@busypeople/lib/time/format';
import {
    CallsKeysKindRotatePostKindEnum,
    type CallnodesKeyOutput,
    type CallnodesNodeOutput,
} from '@busypeople/server/client/api';
import {
    Alert,
    AlertDescription,
    AlertTitle,
} from '@busypeople/ui/components/alert';
import { Button } from '@busypeople/ui/components/button';
import useAPI from '@busypeople/ui/hooks/api/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import { cn } from '@busypeople/ui/lib/utils';

import { RefreshCw, ShieldAlert } from 'lucide-react';

interface ICallKeyProps {
    item: CallnodesKeyOutput;
    nodes: CallnodesNodeOutput[];
    /** Rotated, or refused: read again. */
    onChanged: () => void;
}

/** The room or TURN key: its state, and rotating it. Never its secret. */
export function CallKey({ item, nodes, onChanged }: ICallKeyProps) {
    const { __, __n, __p, locale } = useI18N();
    const { calls: api } = useAPI();
    const { getLogger } = useLogger();
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<null | string>(null);
    const room = item.kind === 'room';
    const date = (at: string) =>
        formatDateTimeLocalized(at, locale, DATETIME_FULL);

    const rotate = async (dropOld: boolean) => {
        setBusy(true);
        setError(null);
        try {
            await api.callsKeysKindRotatePost(
                room
                    ? CallsKeysKindRotatePostKindEnum.Room
                    : CallsKeysKindRotatePostKindEnum.Turn,
                dropOld ? { drop_old: true } : {},
            );
        } catch (err) {
            getLogger(
                '@busypeople/app/pages/admin/call-nodes/keys-section:rotate',
            ).debug('failed to rotate a key of the calls', {
                kind: item.kind,
                ...describeError(err),
            });
            setError(
                getServiceError(err)?.message ??
                    __('Failed to rotate the key.'),
            );
        } finally {
            setBusy(false);
            onChanged();
        }
    };

    // Kept out of the drop until they are back: said before confirming.
    const away = unreachableFor(nodes, item).map((n) => n.name);
    const cut = room
        ? __(
              'For a key that leaked. Everyone in a call is cut for a moment, then comes back on their own.',
          )
        : __(
              'For a key that leaked. Every relay opened with it is cut within 10 minutes: those devices must find another path, or join their call again.',
          );
    const awayText = !away.length
        ? null
        : room
          ? // @gettext: %s is a list of names of call servers
            __(
                'Disconnected now: %s. Nobody can join the calls of these nodes until they are back, and people already in them will lose them within the hour.',
                away.join(', '),
            )
          : // @gettext: %s is a list of names of call servers
            __(
                'Disconnected now: %s. These nodes keep accepting the old key until they are back.',
                away.join(', '),
            );
    const waiting = item.waiting_nodes ?? [];

    return (
        <section
            aria-label={room ? __('Room key') : __('TURN key')}
            className={cn(
                'bg-card',
                'border',
                'flex',
                'flex-col',
                'gap-4',
                'p-5',
                'rounded-xl',
            )}
        >
            <header>
                <h2 className={cn('font-semibold')}>
                    {room ? __('Room key') : __('TURN key')}
                </h2>
                <p className={cn('text-muted-foreground', 'text-sm')}>
                    {room
                        ? __('Signs what lets a device into a call.')
                        : __('Signs what lets a device open a relay.')}
                </p>
            </header>
            {!item.rotatable ? (
                <Alert>
                    <AlertDescription>
                        {__(
                            'The setting calls.turn_secret is used instead: it doesn’t rotate. Empty it to let the server make and rotate its own key.',
                        )}
                    </AlertDescription>
                </Alert>
            ) : (
                <>
                    <dl
                        className={cn(
                            'gap-x-4',
                            'gap-y-2',
                            'grid',
                            'grid-cols-[auto_minmax(0,1fr)]',
                            'text-sm',
                        )}
                    >
                        {item.created_at && (
                            <>
                                <dt className={cn('text-muted-foreground')}>
                                    {__('Created')}
                                </dt>
                                <dd>{date(item.created_at)}</dd>
                            </>
                        )}
                        {item.next_rotation_at && (
                            <>
                                <dt className={cn('text-muted-foreground')}>
                                    {__('Rotates by itself')}
                                </dt>
                                <dd>{date(item.next_rotation_at)}</dd>
                            </>
                        )}
                        {item.previous_valid_until && (
                            <>
                                <dt className={cn('text-muted-foreground')}>
                                    {__('Previous key valid until')}
                                </dt>
                                <dd>{date(item.previous_valid_until)}</dd>
                            </>
                        )}
                    </dl>
                    {item.rotating && (
                        <Alert>
                            <AlertTitle>{__('Rotating')}</AlertTitle>
                            <AlertDescription>
                                {waiting.length
                                    ? // @gettext: %2$s is a list of names of call servers
                                      __n(
                                          '%1$d node doesn’t have the new key yet: %2$s.',
                                          '%1$d nodes don’t have the new key yet: %2$s.',
                                          waiting.length,
                                          waiting.length,
                                          waiting.map((n) => n.name).join(', '),
                                      )
                                    : __(
                                          'The nodes have the new key: the previous one stops working soon.',
                                      )}
                            </AlertDescription>
                        </Alert>
                    )}
                    {error && (
                        <Alert variant="destructive">
                            <AlertDescription>{error}</AlertDescription>
                        </Alert>
                    )}
                    <div className={cn('flex', 'flex-wrap', 'gap-2')}>
                        <Button
                            confirmOnClick={{
                                message: __(
                                    'A new key replaces it, without cutting any call: the previous one works until every node has the new one, then an hour more.',
                                ),
                                title: room
                                    ? __('Rotate the room key?')
                                    : __('Rotate the TURN key?'),
                            }}
                            disabled={busy || !!item.rotating}
                            type="button"
                            variant="outline"
                            onClick={() => void rotate(false)}
                        >
                            <RefreshCw className={cn('size-4')} />
                            {__p('call-key', 'Rotate')}
                        </Button>
                        <Button
                            confirmOnClick={{
                                message: awayText ? `${cut} ${awayText}` : cut,
                                title: room
                                    ? __('Drop the old room keys now?')
                                    : __('Drop the old TURN keys now?'),
                            }}
                            disabled={busy}
                            type="button"
                            variant="destructive"
                            onClick={() => void rotate(true)}
                        >
                            <ShieldAlert className={cn('size-4')} />
                            {__('Rotate and drop the old keys')}
                        </Button>
                    </div>
                </>
            )}
        </section>
    );
}
