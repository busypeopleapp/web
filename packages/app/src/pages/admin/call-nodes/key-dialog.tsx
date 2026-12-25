import { hostVariables } from '@busypeople/app/pages/admin/call-nodes/nodes';
import type {
    CallnodesNodeKeyOutput,
    CallnodesNodeOutput,
} from '@busypeople/server/client/api';
import {
    Alert,
    AlertDescription,
    AlertTitle,
} from '@busypeople/ui/components/alert';
import { Button } from '@busypeople/ui/components/button';
import { CopyButton } from '@busypeople/ui/components/copy-button';
import { CopyField } from '@busypeople/ui/components/copy-field';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@busypeople/ui/components/dialog';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

import { LoaderCircle } from 'lucide-react';

/** A key just made, kept nowhere but in the dialog that shows it. */
export interface INewNodeKey extends CallnodesNodeKeyOutput {
    /**
     * Why there is one: a new node, one replacing the node's, or one
     * replacing it at once (the old one is revoked already).
     */
    reason: 'created' | 'replaced' | 'revoked';
}

interface INodeKeyDialogProps {
    made: INewNodeKey;
    /** The node now, as it is read again; none: deleted meanwhile. */
    node?: CallnodesNodeOutput;
    /** Closed: the key can't be seen any more. */
    onClose: () => void;
}

/**
 * The key of a node, shown once, with the variables to set on its host, then
 * whether the node connected with it. Escape or a click beside it doesn't
 * close it: the key would be lost.
 */
export function NodeKeyDialog({ made, node, onClose }: INodeKeyDialogProps) {
    const { __ } = useI18N();
    const variables = hostVariables(made.node.kind, made.control_url, made.key);
    const connected =
        node?.health === 'up' &&
        (made.reason === 'created' || !node.key_pending);

    return (
        <Dialog
            open
            onOpenChange={(open) => {
                if (!open) onClose();
            }}
        >
            <DialogContent
                className={cn('sm:max-w-lg')}
                onEscapeKeyDown={(e) => e.preventDefault()}
                onInteractOutside={(e) => e.preventDefault()}
            >
                <DialogHeader>
                    <DialogTitle>
                        {
                            // @gettext: %s is the name of a call server
                            __('Key of %s', made.node.name)
                        }
                    </DialogTitle>
                    <DialogDescription>
                        {made.reason === 'created'
                            ? __(
                                  'The server isn’t started from here: start it on its host with these variables.',
                              )
                            : __(
                                  'Restart the server on its host with these variables.',
                              )}
                    </DialogDescription>
                </DialogHeader>
                <Alert variant="warning">
                    <AlertTitle>{__('Copy this key now')}</AlertTitle>
                    <AlertDescription>
                        {__(
                            'It won’t be shown again. If you lose it, replace it with a new one.',
                        )}
                    </AlertDescription>
                </Alert>
                <CopyField
                    label={__('Key of the node')}
                    slot="node-key"
                    value={made.key}
                />
                <div className={cn('flex', 'flex-col', 'gap-2')}>
                    <div
                        className={cn(
                            'flex',
                            'items-center',
                            'justify-between',
                            'text-sm',
                        )}
                    >
                        <span className={cn('font-medium')}>
                            {__('Variables to set on the host')}
                        </span>
                        <CopyButton value={variables} />
                    </div>
                    <pre
                        className={cn(
                            'bg-muted',
                            'break-all',
                            'font-mono',
                            'p-3',
                            'rounded-lg',
                            'text-xs',
                            'whitespace-pre-wrap',
                        )}
                        data-slot="node-variables"
                    >
                        {variables}
                    </pre>
                </div>
                {made.reason === 'revoked' ? (
                    <Alert>
                        <AlertDescription>
                            {__(
                                'The previous key no longer works: the node stays disconnected until it restarts with this one.',
                            )}
                        </AlertDescription>
                    </Alert>
                ) : connected ? (
                    <Alert variant="success">
                        <AlertTitle>{__('The node is up')}</AlertTitle>
                        <AlertDescription>
                            {__('It connected with this key.')}
                        </AlertDescription>
                    </Alert>
                ) : (
                    <p
                        aria-live="polite"
                        className={cn(
                            'flex',
                            'gap-2',
                            'items-center',
                            'text-muted-foreground',
                            'text-sm',
                        )}
                    >
                        <LoaderCircle
                            aria-hidden
                            className={cn('animate-spin', 'size-4')}
                        />
                        {__('Waiting for the node to connect with this key…')}
                    </p>
                )}
                <DialogFooter>
                    <Button type="button" onClick={onClose}>
                        {__('I saved the key')}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
