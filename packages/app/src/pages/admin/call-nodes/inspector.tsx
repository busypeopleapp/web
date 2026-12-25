import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';

import { NodeBadges } from '@busypeople/app/pages/admin/call-nodes/badges';
import { CallNodeForm } from '@busypeople/app/pages/admin/call-nodes/form';
import type { INewNodeKey } from '@busypeople/app/pages/admin/call-nodes/key-dialog';
import {
    embeddedTakesCalls,
    isLastInService,
} from '@busypeople/app/pages/admin/call-nodes/nodes';
import { NodeRemoval } from '@busypeople/app/pages/admin/call-nodes/removal';
import {
    callNodeFormSchema,
    type CallNodeFormValues,
    callNodeFormValues,
    toCallNodePatchInput,
    toCallNodePostInput,
} from '@busypeople/app/pages/admin/call-nodes/schema';
import { describeError } from '@busypeople/lib/error/describe';
import { getServiceError } from '@busypeople/lib/error/service.error';
import { setServiceErrors } from '@busypeople/lib/form/set-service-errors';
import { formatBitRate } from '@busypeople/lib/numbers/format';
import type {
    CallnodesNodeOutput,
    CallnodesPatchInputStateEnum,
} from '@busypeople/server/client/api';
import {
    Alert,
    AlertDescription,
    AlertTitle,
} from '@busypeople/ui/components/alert';
import { Badge } from '@busypeople/ui/components/badge';
import { Button } from '@busypeople/ui/components/button';
import { RelativeTime } from '@busypeople/ui/components/relative-time';
import useAPI from '@busypeople/ui/hooks/api/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import { cn } from '@busypeople/ui/lib/utils';

import { zodResolver } from '@hookform/resolvers/zod';
import { KeyRound, Play, ShieldAlert } from 'lucide-react';

const LOG = '@busypeople/app/pages/admin/call-nodes/inspector';

/** The form of a node, with its rules in the user's language. */
function useCallNodeForm(node?: CallnodesNodeOutput) {
    const { __ } = useI18N();
    const schema = useMemo(
        () =>
            callNodeFormSchema({
                turnUrls: __(
                    'Give up to 8 addresses that start with turn: or turns:',
                ),
                url: __('Give an address that starts with wss:// or ws://'),
            }),
        [__],
    );
    return useForm<CallNodeFormValues>({
        defaultValues: callNodeFormValues(node),
        // Read again every few seconds: what is being typed stays.
        resetOptions: { keepDirtyValues: true, keepErrors: true },
        resolver: zodResolver(schema),
        values: node ? callNodeFormValues(node) : undefined,
    });
}

interface INewNodeInspectorProps {
    nodes: CallnodesNodeOutput[];
    onCreated: (made: INewNodeKey) => void;
}

/** A node to add: what it is, then its key (in a dialog). */
export function NewNodeInspector({ nodes, onCreated }: INewNodeInspectorProps) {
    const { __ } = useI18N();
    const { calls: api } = useAPI();
    const { getLogger } = useLogger();
    const form = useCallNodeForm();

    const onSubmit = async (values: CallNodeFormValues) => {
        try {
            const { data } = await api.callsNodesPost(
                toCallNodePostInput(values),
            );
            onCreated({ ...data, reason: 'created' });
        } catch (err) {
            getLogger(`${LOG}:create`).debug(
                'failed to create a call node',
                describeError(err),
            );
            if (!setServiceErrors(form, err)) {
                form.setError('root', {
                    message: __('Failed to add the node.'),
                });
            }
        }
    };

    return (
        <div className={cn('flex', 'flex-col', 'gap-5', 'p-5')}>
            <div className={cn('flex', 'flex-col', 'gap-1')}>
                <h2
                    className={cn('font-semibold', 'text-lg', 'tracking-tight')}
                >
                    {__('New node')}
                </h2>
                <p className={cn('text-muted-foreground', 'text-sm')}>
                    {__(
                        'Adding a node here gives it a key. It doesn’t start a server: you start it on its host, with that key.',
                    )}
                </p>
            </div>
            <CallNodeForm
                embeddedInUse={embeddedTakesCalls(nodes)}
                form={form}
                onSubmit={onSubmit}
            />
        </div>
    );
}

interface INodeInspectorProps {
    node: CallnodesNodeOutput;
    /** Every node: draining one depends on the others. */
    nodes: CallnodesNodeOutput[];
    /** Changed: the node as the server returned it. */
    onChanged: (node: CallnodesNodeOutput) => void;
    onKey: (made: INewNodeKey) => void;
    onRemoved: (id: string) => void;
    turnRotatable?: boolean;
}

/** A node: its state and load, its fields, its key, and removing it. */
export function NodeInspector({
    node,
    nodes,
    onChanged,
    onKey,
    onRemoved,
    turnRotatable,
}: INodeInspectorProps) {
    const { __, __p } = useI18N();
    const { calls: api } = useAPI();
    const { getLogger } = useLogger();
    const form = useCallNodeForm(node);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<null | string>(null);
    const sfu = node.kind === 'sfu';

    const onSubmit = async (values: CallNodeFormValues) => {
        const patch = toCallNodePatchInput(values, node);
        if (!Object.keys(patch).length) {
            form.reset(callNodeFormValues(node));
            return;
        }
        try {
            const { data } = await api.callsNodesIdPatch(node.id, patch);
            form.reset(callNodeFormValues(data));
            onChanged(data);
        } catch (err) {
            getLogger(`${LOG}:save`).debug('failed to save a call node', {
                id: node.id,
                ...describeError(err),
            });
            if (!setServiceErrors(form, err)) {
                form.setError('root', {
                    message: __('Failed to save changes.'),
                });
            }
        }
    };

    // An action of its own, outside the form.
    const act = async (failed: string, action: () => Promise<void>) => {
        setBusy(true);
        setError(null);
        try {
            await action();
        } catch (err) {
            getLogger(`${LOG}:act`).debug('failed to act on a call node', {
                id: node.id,
                ...describeError(err),
            });
            setError(getServiceError(err)?.message ?? failed);
        } finally {
            setBusy(false);
        }
    };
    const setState = (state: CallnodesPatchInputStateEnum) =>
        act(__('Failed to change the node.'), async () => {
            onChanged((await api.callsNodesIdPatch(node.id, { state })).data);
        });
    const replaceKey = (dropOld: boolean) =>
        act(__('Failed to replace the key.'), async () => {
            const { data } = await api.callsNodesIdKeyPost(
                node.id,
                dropOld ? { drop_old: true } : {},
            );
            onKey({ ...data, reason: dropOld ? 'revoked' : 'replaced' });
        });

    return (
        <div
            className={cn('flex', 'flex-col', 'gap-6', 'p-5')}
            data-slot="node-inspector"
        >
            <div className={cn('flex', 'flex-col', 'gap-2')}>
                <span className={cn('text-muted-foreground', 'text-xs')}>
                    {sfu ? __('SFU (media)') : __('TURN (relays)')}
                </span>
                <h2
                    className={cn(
                        'font-semibold',
                        'text-lg',
                        'tracking-tight',
                        'wrap-break-word',
                    )}
                >
                    {node.name}
                </h2>
                <div className={cn('flex', 'flex-wrap', 'gap-1')}>
                    <NodeBadges node={node} />
                    {node.embedded && (
                        <Badge variant="outline">
                            {__p('call-node', 'Embedded')}
                        </Badge>
                    )}
                </div>
            </div>

            <NodeNotices node={node} nodes={nodes} />
            {error && (
                <Alert variant="destructive">
                    <AlertDescription>{error}</AlertDescription>
                </Alert>
            )}
            <NodeDetails node={node} />

            {!node.embedded && (
                <>
                    <CallNodeForm
                        embeddedInUse={false}
                        form={form}
                        node={node}
                        onSubmit={onSubmit}
                    />
                    <Section title={__('Key of the node')}>
                        <p className={cn('text-muted-foreground', 'text-sm')}>
                            {node.key_pending
                                ? __(
                                      'A new key was made and isn’t used yet: the previous one works until the node connects with it.',
                                  )
                                : sfu
                                  ? __(
                                        'The node must restart to use another key, which ends its calls: drain it first.',
                                    )
                                  : __(
                                        'The node must restart to use another key, which cuts its relays: drain it first.',
                                    )}
                        </p>
                        <div className={cn('flex', 'flex-wrap', 'gap-2')}>
                            <Button
                                confirmOnClick={{
                                    message: __(
                                        'The current key works until the node connects with the new one.',
                                    ),
                                    title: __('Replace the key of this node?'),
                                }}
                                disabled={busy}
                                type="button"
                                variant="outline"
                                onClick={() => void replaceKey(false)}
                            >
                                <KeyRound className={cn('size-4')} />
                                {__('Replace the key')}
                            </Button>
                            <Button
                                className={cn('text-destructive')}
                                confirmOnClick={{
                                    message: __(
                                        'For a key that leaked. The current one stops working at once: the node is disconnected until it restarts with the new one.',
                                    ),
                                    title: __(
                                        'Revoke the key of this node now?',
                                    ),
                                }}
                                disabled={busy}
                                type="button"
                                variant="ghost"
                                onClick={() => void replaceKey(true)}
                            >
                                <ShieldAlert className={cn('size-4')} />
                                {__('Replace and revoke now')}
                            </Button>
                        </div>
                    </Section>
                    {node.state === 'draining' && (
                        <Button
                            className={cn('self-start')}
                            disabled={busy}
                            type="button"
                            onClick={() => void setState('active')}
                        >
                            <Play className={cn('size-4')} />
                            {__('Put back in service')}
                        </Button>
                    )}
                    <NodeRemoval
                        busy={busy}
                        last={isLastInService(nodes, node)}
                        node={node}
                        turnRotatable={turnRotatable}
                        onDrain={() => void setState('draining')}
                        onRemoved={() => onRemoved(node.id)}
                    />
                </>
            )}
        </div>
    );
}

/** A titled part of the inspector. */
function Section({
    children,
    title,
}: {
    children: React.ReactNode;
    title: string;
}) {
    return (
        <section className={cn('flex', 'flex-col', 'gap-3')}>
            <h3 className={cn('font-semibold', 'text-sm')}>{title}</h3>
            {children}
        </section>
    );
}

/** What needs the admin's attention about a node. */
function NodeNotices({
    node,
    nodes,
}: {
    node: CallnodesNodeOutput;
    nodes: CallnodesNodeOutput[];
}) {
    const { __ } = useI18N();
    const prefix = node.kind === 'sfu' ? 'SFU' : 'TURN';
    return (
        <>
            {node.embedded && (
                <Alert>
                    <AlertDescription>
                        {node.accepts_calls
                            ? __(
                                  'This SFU runs inside the server, which registers it by itself: nothing to change here. It takes every new call, and the other SFUs aren’t used until SFU_EMBEDDED is turned off.',
                              )
                            : __(
                                  'This SFU runs inside the server, which registers it by itself: nothing to change here.',
                              )}
                    </AlertDescription>
                </Alert>
            )}
            {!node.embedded &&
                node.kind === 'sfu' &&
                embeddedTakesCalls(nodes) && (
                    <Alert variant="warning">
                        <AlertTitle>{__('This SFU isn’t used')}</AlertTitle>
                        <AlertDescription>
                            {__(
                                'The SFU embedded in the server takes every call until SFU_EMBEDDED is turned off.',
                            )}
                        </AlertDescription>
                    </Alert>
                )}
            {node.key_conflict_at && (
                <Alert variant="destructive">
                    <AlertTitle>
                        {__('Two processes use the key of this node')}
                    </AlertTitle>
                    <AlertDescription>
                        <span>
                            <RelativeTime
                                at={node.key_conflict_at}
                                sentence={(ago) =>
                                    // @gettext: %s is a moment, like "2 minutes ago"
                                    __(
                                        'Last seen %s. Each one disconnects the other: stop one, or give it a node of its own.',
                                        ago,
                                    )
                                }
                            />
                        </span>
                    </AlertDescription>
                </Alert>
            )}
            {node.health === 'registered' && (
                <Alert>
                    <AlertTitle>{__('Waiting for the node')}</AlertTitle>
                    <AlertDescription>
                        {
                            // @gettext: %1$s and %2$s are names of environment variables
                            __(
                                'It never connected. Start it on its host with %1$s and %2$s. If its key is lost, replace it.',
                                `${prefix}_CONTROL_URL`,
                                `${prefix}_CONTROL_KEY`,
                            )
                        }
                    </AlertDescription>
                </Alert>
            )}
            {node.health === 'down' && (
                <Alert variant="warning">
                    <AlertTitle>{__('The node is silent')}</AlertTitle>
                    <AlertDescription>
                        {node.kind === 'sfu'
                            ? __(
                                  'Its calls go on for now. They end if it stays silent for 5 minutes.',
                              )
                            : __(
                                  'Devices no longer get its addresses until it is back.',
                              )}
                    </AlertDescription>
                </Alert>
            )}
            {node.health === 'lost' && (
                <Alert variant="destructive">
                    <AlertTitle>{__('The node is lost')}</AlertTitle>
                    <AlertDescription>
                        {node.kind === 'sfu'
                            ? __(
                                  'It was silent for 5 minutes: its calls ended. It is used again if it comes back.',
                              )
                            : __(
                                  'It was silent for 5 minutes. It is used again if it comes back.',
                              )}
                    </AlertDescription>
                </Alert>
            )}
        </>
    );
}

/** What a node carries and says of itself: what isn't known is left out. */
function NodeDetails({ node }: { node: CallnodesNodeOutput }) {
    const { __, __p } = useI18N();
    const rows: [string, React.ReactNode][] = [];
    if (node.devices !== null) {
        rows.push([
            __p('call-node', 'Devices'),
            `${node.devices} / ${node.capacity}`,
        ]);
    }
    if (node.calls !== null) {
        rows.push([__p('call-node', 'Ongoing calls'), node.calls]);
    }
    if (node.relays !== null) {
        rows.push([
            __p('call-node', 'Relays'),
            `${node.relays} / ${node.capacity}`,
        ]);
    }
    if (node.bandwidth_out !== null) {
        rows.push([
            __p('call-node', 'Bandwidth out'),
            formatBitRate(node.bandwidth_out),
        ]);
    }
    // Always 0 on a host it isn't measured on (not Linux).
    if (node.cpu) {
        rows.push([__p('call-node', 'CPU'), `${Math.round(node.cpu)} %`]);
    }
    if (node.load_at) {
        rows.push([
            __p('call-node', 'Measured'),
            <RelativeTime at={node.load_at} key="load" />,
        ]);
    }
    if (node.embedded && node.url) {
        rows.push([
            __p('call-node', 'Address'),
            <span className={cn('break-all')} key="url">
                {node.url}
            </span>,
        ]);
    }
    if (node.public_ips?.length) {
        rows.push([
            __('Public IPs'),
            <span className={cn('break-all', 'font-mono')} key="ips">
                {node.public_ips.join(', ')}
            </span>,
        ]);
    }
    if (node.version) rows.push([__p('call-node', 'Version'), node.version]);
    if (node.last_seen_at) {
        rows.push([
            __p('call-node', 'Last seen'),
            <RelativeTime at={node.last_seen_at} key="seen" />,
        ]);
    }
    if (!rows.length) return null;
    return (
        <dl
            className={cn(
                'border',
                'gap-x-4',
                'gap-y-2',
                'grid',
                'grid-cols-[auto_minmax(0,1fr)]',
                'px-4',
                'py-3',
                'rounded-lg',
                'tabular-nums',
                'text-sm',
            )}
            data-slot="node-details"
        >
            {rows.map(([label, value]) => (
                <div className={cn('contents')} key={label}>
                    <dt className={cn('text-muted-foreground')}>{label}</dt>
                    <dd>{value}</dd>
                </div>
            ))}
        </dl>
    );
}
