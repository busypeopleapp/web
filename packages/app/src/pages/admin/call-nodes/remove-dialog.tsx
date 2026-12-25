import { useState } from 'react';

import { describeError } from '@busypeople/lib/error/describe';
import {
    getServiceError,
    isNotFoundError,
} from '@busypeople/lib/error/service.error';
import type {
    CallnodesNodeOutput,
    ResterrorsErrorData,
} from '@busypeople/server/client/api';
import {
    Alert,
    AlertDescription,
    AlertTitle,
} from '@busypeople/ui/components/alert';
import { Button } from '@busypeople/ui/components/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@busypeople/ui/components/dialog';
import useAPI from '@busypeople/ui/hooks/api/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import { cn } from '@busypeople/ui/lib/utils';

import { Trash2 } from 'lucide-react';

interface IRemoveNodeDialogProps {
    node: CallnodesNodeOutput;
    onClose: () => void;
    onRemoved: () => void;
    /**
     * The TURN key can rotate: a deleted node no longer knows the secret.
     * Undefined while it isn't known.
     */
    turnRotatable?: boolean;
}

/**
 * Deletes a node, once confirmed. The server refuses one in use, even if a
 * call started since the page was read: what it would cut is then said, and
 * confirmed on its own, before it is deleted all the same.
 */
export function RemoveNodeDialog({
    node,
    onClose,
    onRemoved,
    turnRotatable,
}: IRemoveNodeDialogProps) {
    const { __, __n } = useI18N();
    const { calls: api } = useAPI();
    const { getLogger } = useLogger();
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<null | string>(null);
    // What deleting it cuts, as the server refused it.
    const [cuts, setCuts] = useState<null | ResterrorsErrorData>(null);

    const remove = async () => {
        setBusy(true);
        setError(null);
        try {
            await api.callsNodesIdDelete(node.id, cuts ? true : undefined);
            onRemoved();
        } catch (err) {
            getLogger(
                '@busypeople/app/pages/admin/call-nodes/remove-dialog:remove',
            ).debug('failed to delete a call node', {
                id: node.id,
                ...describeError(err),
            });
            const refusal = getServiceError(err);
            if (isNotFoundError(err)) onRemoved();
            else if (!cuts && refusal?.type === 'CallNodeInUse') {
                setCuts(refusal.data ?? {});
            } else {
                setError(refusal?.message ?? __('Failed to delete the node.'));
            }
        } finally {
            setBusy(false);
        }
    };

    const calls = cuts?.calls ?? 0;
    const relays = cuts?.relays ?? 0;

    // What deleting it now cuts.
    const cutText = !cuts
        ? null
        : node.kind === 'sfu'
          ? __n(
                'This ends %d call for everyone in it.',
                'This ends %d calls for everyone in them.',
                calls,
                calls,
            )
          : relays
            ? __n(
                  'This cuts %d relay: its device loses the sound and video of its call until it finds another path.',
                  'This cuts %d relays: their devices lose the sound and video of their calls until they find another path.',
                  relays,
                  relays,
              )
            : __(
                  'Devices that just got its addresses may be opening their relay: they would have to find another path.',
              );

    return (
        <Dialog
            open
            onOpenChange={(open) => {
                if (!open) onClose();
            }}
        >
            <DialogContent className={cn('sm:max-w-md')}>
                <DialogHeader>
                    <DialogTitle>
                        {cuts
                            ? // @gettext: %s is the name of a call server
                              __('%s is in use: delete it anyway?', node.name)
                            : __('Delete “%s”?', node.name)}
                    </DialogTitle>
                    <DialogDescription>
                        {cutText && `${cutText} `}
                        {__(
                            'It can no longer connect. This doesn’t stop its process: stop it on its host.',
                        )}
                    </DialogDescription>
                </DialogHeader>
                {node.from_init && (
                    <Alert variant="warning">
                        <AlertTitle>{__('It would come back')}</AlertTitle>
                        <AlertDescription>
                            {__(
                                'This node is listed in INIT_CALLS_NODES: the next “server init” creates it again. Take it out of that list too.',
                            )}
                        </AlertDescription>
                    </Alert>
                )}
                {node.kind === 'turn' && turnRotatable === false && (
                    <Alert variant="warning">
                        <AlertTitle>
                            {__('It still knows the secret')}
                        </AlertTitle>
                        <AlertDescription>
                            {__(
                                'The TURN secret comes from the setting calls.turn_secret, so it isn’t replaced: change it if this server is no longer trusted.',
                            )}
                        </AlertDescription>
                    </Alert>
                )}
                {error && (
                    <Alert variant="destructive">
                        <AlertDescription>{error}</AlertDescription>
                    </Alert>
                )}
                <DialogFooter>
                    <Button type="button" variant="outline" onClick={onClose}>
                        {__('Cancel')}
                    </Button>
                    <Button
                        disabled={busy}
                        type="button"
                        variant="destructive"
                        onClick={() => void remove()}
                    >
                        <Trash2 className={cn('size-4')} />
                        {busy
                            ? __('Deleting...')
                            : cuts
                              ? __('Delete anyway')
                              : __('Delete')}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
