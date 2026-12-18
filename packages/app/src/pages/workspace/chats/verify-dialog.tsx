import * as React from 'react';
import { useForm } from 'react-hook-form';

import {
    pastedCodeSchema,
    type PastedCodeValues,
} from '@busypeople/app/pages/workspace/chats/verify-schema';
import {
    safetyGroups,
    safetyText,
    sameSafetyCode,
} from '@busypeople/lib/e2ee/safety';
import { describeError } from '@busypeople/lib/error/describe';
import { Alert, AlertDescription } from '@busypeople/ui/components/alert';
import { Badge } from '@busypeople/ui/components/badge';
import { Button } from '@busypeople/ui/components/button';
import { CopyButton } from '@busypeople/ui/components/copy-button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@busypeople/ui/components/dialog';
import { Form, FormSubmit, FormTextarea } from '@busypeople/ui/components/form';
import { QrCode } from '@busypeople/ui/components/qr-code';
import { QrScanner } from '@busypeople/ui/components/qr-scanner';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import { User } from '@busypeople/ui/components/user';
import useAPI from '@busypeople/ui/hooks/api/use';
import useSafetyCode from '@busypeople/ui/hooks/e2ee/use-safety-code';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

import { zodResolver } from '@hookform/resolvers/zod';

interface IVerifyDialogProps {
    onOpenChange: (open: boolean) => void;
    /** The person to verify; the dialog is open while set. */
    peer: null | string;
}

/** The dialog's body, mounted only while it is open on someone. */
function VerifyContent({ peer }: { peer: string }) {
    const { __, __p } = useI18N();
    const { workspaces: workspacesAPI } = useAPI();
    const { workspace } = useWorkspace();
    const { getLogger } = useLogger();
    const safety = useSafetyCode(peer);
    const [scanning, setScanning] = React.useState(false);
    // Their code, pasted from another channel, compared here.
    const [pasting, setPasting] = React.useState(false);
    const pasteForm = useForm<PastedCodeValues>({
        defaultValues: { code: '' },
        resolver: zodResolver(pastedCodeSchema),
    });
    const [scan, setScan] = React.useState<'match' | 'mismatch' | null>(null);
    const [failed, setFailed] = React.useState(false);

    const name = (
        <User
            api={workspacesAPI}
            className={cn('font-semibold')}
            id={peer}
            workspaceId={workspace?.id ?? ''}
        />
    );

    const act = async (action: () => Promise<void>) => {
        setFailed(false);
        try {
            await action();
        } catch (err) {
            getLogger('@busypeople/app/pages/workspace/chats:verify').warn(
                'could not save the verification',
                describeError(err),
            );
            setFailed(true);
        }
    };

    if (safety.loading) {
        return <Skeleton className={cn('h-48', 'w-full')} />;
    }

    if (safety.missing || !safety.code) {
        return (
            <p className={cn('text-muted-foreground', 'text-sm')}>
                {__(
                    'There is nothing to compare yet: encryption must be set up on both sides.',
                )}
            </p>
        );
    }

    return (
        <div className={cn('flex', 'flex-col', 'gap-4')}>
            <DialogDescription>
                {__(
                    'Compare these numbers with the ones they see, in person or on a call you trust. If they match, your private chats with them can be read by no one else.',
                )}
            </DialogDescription>
            <div className={cn('flex', 'flex-wrap', 'gap-2', 'items-center')}>
                {name}
                {safety.verified && <Badge>{__('Verified')}</Badge>}
                {safety.lapsed && (
                    <Badge variant="destructive">
                        {__('Their identity changed')}
                    </Badge>
                )}
            </div>
            {safety.lapsed && (
                <Alert variant="destructive">
                    <AlertDescription>
                        {__(
                            'They made a new identity since you verified them. Compare the numbers again.',
                        )}
                    </AlertDescription>
                </Alert>
            )}
            <output
                aria-label={__('Safety code')}
                className={cn(
                    'font-mono',
                    'gap-x-4',
                    'gap-y-1',
                    'grid',
                    'grid-cols-4',
                    'text-base',
                    'tracking-wider',
                )}
            >
                {safetyGroups(safety.code).map((group, i) => (
                    <span key={i}>{group}</span>
                ))}
            </output>
            {/* Or by writing: theirs sent in another channel, pasted here. */}
            <div className={cn('flex', 'flex-wrap', 'gap-2')}>
                <CopyButton
                    label={__('Copy the code')}
                    size="sm"
                    value={safetyText(safety.code)}
                />
                <Button
                    size="sm"
                    type="button"
                    variant="outline"
                    onClick={() => {
                        setScan(null);
                        setScanning(false);
                        setPasting((p) => !p);
                    }}
                >
                    {pasting
                        ? __p('safety-code', 'Hide')
                        : __('Paste their code')}
                </Button>
            </div>
            {pasting && (
                <Form
                    className={cn('flex', 'flex-col', 'gap-2')}
                    form={pasteForm}
                    onSubmit={({ code }) =>
                        setScan(
                            sameSafetyCode(safety.code!, code)
                                ? 'match'
                                : 'mismatch',
                        )
                    }
                >
                    <FormTextarea
                        control={pasteForm.control}
                        description={__(
                            'The 60 digits they sent you, in a message or a mail.',
                        )}
                        label={__('Their code')}
                        name="code"
                        required
                        rows={3}
                    />
                    <FormSubmit className={cn('self-start')} size="sm">
                        {__p('safety-code', 'Compare')}
                    </FormSubmit>
                </Form>
            )}
            {scanning ? (
                <QrScanner
                    className={cn('aspect-square', 'w-full')}
                    onScan={(value) => {
                        setScanning(false);
                        setScan(value === safety.code ? 'match' : 'mismatch');
                    }}
                />
            ) : (
                <QrCode
                    className={cn('self-center')}
                    label={__('Safety code')}
                    size={192}
                    value={safety.code}
                />
            )}
            {scan === 'match' && (
                <Alert variant="success">
                    <AlertDescription>
                        {__('The codes match.')}
                    </AlertDescription>
                </Alert>
            )}
            {scan === 'mismatch' && (
                <Alert variant="destructive">
                    <AlertDescription>
                        {__('The codes differ: do not mark them verified.')}
                    </AlertDescription>
                </Alert>
            )}
            {failed && (
                <Alert variant="destructive">
                    <AlertDescription>
                        {__('It could not be saved. Try again.')}
                    </AlertDescription>
                </Alert>
            )}
            <DialogFooter>
                <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                        setScan(null);
                        setPasting(false);
                        setScanning((s) => !s);
                    }}
                >
                    {scanning ? __('Show my code') : __('Scan their code')}
                </Button>
                {safety.verified ? (
                    <Button
                        type="button"
                        variant="outline"
                        onClick={() => void act(safety.unverify)}
                    >
                        {__('Remove the verification')}
                    </Button>
                ) : (
                    <Button
                        disabled={scan === 'mismatch'}
                        type="button"
                        onClick={() => void act(safety.verify)}
                    >
                        {__('Mark as verified')}
                    </Button>
                )}
            </DialogFooter>
        </div>
    );
}

/**
 * Verifying someone: the safety code both people compare (digits, and a QR
 * code to scan), and marking them verified once it matches.
 */
export function VerifyDialog({ onOpenChange, peer }: IVerifyDialogProps) {
    const { __ } = useI18N();
    return (
        <Dialog open={!!peer} onOpenChange={onOpenChange}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>{__('Verify their identity')}</DialogTitle>
                </DialogHeader>
                {peer && <VerifyContent peer={peer} />}
            </DialogContent>
        </Dialog>
    );
}
