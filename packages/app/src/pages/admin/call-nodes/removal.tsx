import { useState } from 'react';

import {
    drainGraceEnd,
    removalStep,
} from '@busypeople/app/pages/admin/call-nodes/nodes';
import { RemoveNodeDialog } from '@busypeople/app/pages/admin/call-nodes/remove-dialog';
import {
    formatDateTimeLocalized,
    TIME_WITH_SECONDS,
} from '@busypeople/lib/time/format';
import type { CallnodesNodeOutput } from '@busypeople/server/client/api';
import { Button } from '@busypeople/ui/components/button';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

import { Check, PauseCircle, Trash2 } from 'lucide-react';

interface INodeRemovalProps {
    /** The node is being changed. */
    busy: boolean;
    /** No other node would take what this one does. */
    last: boolean;
    node: CallnodesNodeOutput;
    onDrain: () => void;
    onRemoved: () => void;
    turnRotatable?: boolean;
}

/**
 * Taking a node out without cutting anyone, step by step: drain it, wait for
 * its calls or relays to end, stop its process, delete it. Or at once, which
 * the dialog confirms with what it cuts.
 */
export function NodeRemoval({
    busy,
    last,
    node,
    onDrain,
    onRemoved,
    turnRotatable,
}: INodeRemovalProps) {
    const { __, __n, locale } = useI18N();
    const [removing, setRemoving] = useState(false);
    const sfu = node.kind === 'sfu';
    const step = removalStep(node);
    const graceEnd = drainGraceEnd(node);

    const lastText = sfu
        ? __(
              'No other SFU takes new calls: nobody can start or join a new call until one does.',
          )
        : __(
              'No other TURN node is up: devices that need a relay only have the TURN servers of calls.ice_urls, if there are any.',
          );
    const drainText = sfu
        ? __('It gets no new call. Those going on stay until they end.')
        : __(
              'Devices that join a call no longer get it. Its open relays stay until their devices leave.',
          );

    const waiting = graceEnd
        ? // @gettext: %s is a time of day
          __(
              'Devices that just got its addresses may still be opening their relay: in use until %s at least.',
              formatDateTimeLocalized(
                  graceEnd.toISOString(),
                  locale,
                  TIME_WITH_SECONDS,
              ),
          )
        : sfu
          ? __n(
                '%d call left.',
                '%d calls left.',
                node.calls ?? 0,
                node.calls ?? 0,
            )
          : __n(
                '%d relay left.',
                '%d relays left.',
                node.relays ?? 0,
                node.relays ?? 0,
            );

    return (
        <section className={cn('flex', 'flex-col', 'gap-3')}>
            <h3 className={cn('font-semibold', 'text-sm')}>
                {__('Take it out of service')}
            </h3>
            <ol className={cn('flex', 'flex-col', 'gap-4')}>
                <Step
                    current={step === 'drain'}
                    done={step !== 'drain'}
                    number={1}
                    title={__('Drain it')}
                >
                    {step === 'drain' && (
                        <>
                            <p>{drainText}</p>
                            <Button
                                className={cn('self-start', 'text-foreground')}
                                confirmOnClick={{
                                    message: last
                                        ? `${lastText} ${drainText}`
                                        : drainText,
                                    title: __('Drain this node?'),
                                }}
                                disabled={busy}
                                type="button"
                                variant="outline"
                                onClick={onDrain}
                            >
                                <PauseCircle className={cn('size-4')} />
                                {__('Drain')}
                            </Button>
                        </>
                    )}
                </Step>
                <Step
                    current={step === 'wait'}
                    done={step === 'delete'}
                    number={2}
                    title={
                        sfu
                            ? __('Wait for its calls to end')
                            : __('Wait for its relays to close')
                    }
                >
                    {step === 'wait' && <p aria-live="polite">{waiting}</p>}
                </Step>
                <Step
                    current={step === 'delete'}
                    done={step === 'delete' && node.health !== 'up'}
                    number={3}
                    title={__('Stop its process, on its host')}
                />
                <Step
                    current={step === 'delete'}
                    number={4}
                    title={__('Delete it here')}
                >
                    {step === 'delete' && (
                        <Button
                            className={cn('self-start')}
                            disabled={busy}
                            type="button"
                            variant="destructive"
                            onClick={() => setRemoving(true)}
                        >
                            <Trash2 className={cn('size-4')} />
                            {__('Delete this node')}
                        </Button>
                    )}
                </Step>
            </ol>
            {step !== 'delete' && (
                <Button
                    className={cn('self-start', 'text-destructive')}
                    disabled={busy}
                    type="button"
                    variant="ghost"
                    onClick={() => setRemoving(true)}
                >
                    <Trash2 className={cn('size-4')} />
                    {__('Delete now, without waiting')}
                </Button>
            )}
            {removing && (
                <RemoveNodeDialog
                    node={node}
                    turnRotatable={turnRotatable}
                    onClose={() => setRemoving(false)}
                    onRemoved={onRemoved}
                />
            )}
        </section>
    );
}

/** A step: done, the one to do now, or a later one. */
function Step({
    children,
    current,
    done = false,
    number,
    title,
}: {
    children?: React.ReactNode;
    current: boolean;
    done?: boolean;
    number: number;
    title: string;
}) {
    return (
        <li
            aria-current={current && !done ? 'step' : undefined}
            className={cn('flex', 'gap-3', 'text-sm')}
        >
            <span
                aria-hidden
                className={cn(
                    'border',
                    'flex',
                    'items-center',
                    'justify-center',
                    'rounded-full',
                    'shrink-0',
                    'size-5',
                    'text-xs',

                    done && ['bg-success/10', 'text-success'],
                )}
            >
                {done ? <Check className={cn('size-3')} /> : number}
            </span>
            <div
                className={cn(
                    'flex',
                    'flex-1',
                    'flex-col',
                    'gap-2',
                    'text-muted-foreground',
                )}
            >
                <span
                    className={cn(
                        current && !done && ['font-medium', 'text-foreground'],
                    )}
                >
                    {title}
                </span>
                {children}
            </div>
        </li>
    );
}
