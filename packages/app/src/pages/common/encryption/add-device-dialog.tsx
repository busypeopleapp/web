import * as React from 'react';
import { useForm } from 'react-hook-form';

import { groupDigits } from '@busypeople/app/pages/common/encryption/schema';
import { describeError } from '@busypeople/lib/error/describe';
import { Alert, AlertDescription } from '@busypeople/ui/components/alert';
import { Button } from '@busypeople/ui/components/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@busypeople/ui/components/dialog';
import {
    Form,
    FormInput,
    FormRootError,
    FormSubmit,
} from '@busypeople/ui/components/form';
import { QrScanner } from '@busypeople/ui/components/qr-scanner';
import {
    Tabs,
    TabsContent,
    TabsList,
    TabsTrigger,
} from '@busypeople/ui/components/tabs';
import type { ILinkRequest } from '@busypeople/ui/hooks/e2ee/context';
import useE2EE from '@busypeople/ui/hooks/e2ee/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import { cn } from '@busypeople/ui/lib/utils';

import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';

const codeSchema = z.object({ code: z.string().trim().min(1) });
type CodeValues = z.infer<typeof codeSchema>;

interface IAddDeviceDialogProps {
    onOpenChange: (open: boolean) => void;
    open: boolean;
}

/**
 * Adds a new browser of the user from this device: reads the code it shows
 * (camera or paste), shows the fingerprint to compare, and only then sends
 * it the identity, encrypted to it.
 */
export function AddDeviceDialog({ onOpenChange, open }: IAddDeviceDialogProps) {
    const { __ } = useI18N();
    const { readLink } = useE2EE();
    const { getLogger } = useLogger();
    const [request, setRequest] = React.useState<ILinkRequest | null>(null);
    const [problem, setProblem] = React.useState<null | string>(null);
    const [sending, setSending] = React.useState(false);
    const [sent, setSent] = React.useState(false);
    const form = useForm<CodeValues>({
        defaultValues: { code: '' },
        resolver: zodResolver(codeSchema),
    });
    const logger = getLogger('@busypeople/app/pages/common/encryption:add');

    const close = (next: boolean) => {
        if (!next) {
            setRequest(null);
            setProblem(null);
            setSent(false);
            form.reset();
        }
        onOpenChange(next);
    };

    const read = async (code: string) => {
        setProblem(null);
        try {
            setRequest(await readLink(code.trim()));
            return true;
        } catch (err) {
            logger.debug('could not read the link code', describeError(err));
            return false;
        }
    };

    const scanned = async (code: string) => {
        if (!(await read(code))) {
            setProblem(__('This code can not be used. Show a new one.'));
        }
    };

    const pasted = async (values: CodeValues) => {
        if (!(await read(values.code))) {
            form.setError('code', {
                message: __('This code can not be used. Show a new one.'),
            });
        }
    };

    const send = async () => {
        if (!request) return;
        setSending(true);
        try {
            await request.send();
            setSent(true);
        } catch (err) {
            logger.warn('could not send the identity', describeError(err));
            setProblem(__('The device could not be added. Try again.'));
        } finally {
            setSending(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={close}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>{__('Add a device')}</DialogTitle>
                    <DialogDescription>
                        {__(
                            'On the new device, open Settings, then Encryption, and show a link code.',
                        )}
                    </DialogDescription>
                </DialogHeader>
                {problem && (
                    <Alert variant="destructive">
                        <AlertDescription>{problem}</AlertDescription>
                    </Alert>
                )}
                {sent ? (
                    <p className={cn('text-sm')}>
                        {__(
                            'Sent. The new device finishes on its own in a few seconds.',
                        )}
                    </p>
                ) : request ? (
                    <div className={cn('flex', 'flex-col', 'gap-2')}>
                        <span className={cn('text-sm')}>
                            {__(
                                'Check that the new device shows exactly these numbers:',
                            )}
                        </span>
                        <output
                            className={cn(
                                'font-mono',
                                'font-semibold',
                                'text-lg',
                                'tracking-wider',
                            )}
                        >
                            {groupDigits(request.fingerprint, 4)}
                        </output>
                        <span
                            className={cn('text-muted-foreground', 'text-sm')}
                        >
                            {__(
                                'If they differ, cancel: someone else may be trying to read your messages.',
                            )}
                        </span>
                    </div>
                ) : (
                    <Tabs defaultValue="scan">
                        <TabsList>
                            <TabsTrigger value="scan">
                                {__('Scan the code')}
                            </TabsTrigger>
                            <TabsTrigger value="paste">
                                {__('Paste the code')}
                            </TabsTrigger>
                        </TabsList>
                        <TabsContent value="scan">
                            <QrScanner
                                className={cn('aspect-square', 'w-full')}
                                onScan={(code) => void scanned(code)}
                            />
                        </TabsContent>
                        <TabsContent value="paste">
                            <Form form={form} onSubmit={pasted}>
                                <div
                                    className={cn('flex', 'flex-col', 'gap-4')}
                                >
                                    <FormRootError />
                                    <FormInput
                                        autoComplete="off"
                                        control={form.control}
                                        label={__('Link code')}
                                        name="code"
                                        required
                                    />
                                    <FormSubmit className={cn('self-start')}>
                                        {__('Continue')}
                                    </FormSubmit>
                                </div>
                            </Form>
                        </TabsContent>
                    </Tabs>
                )}
                <DialogFooter>
                    {sent ? (
                        <Button type="button" onClick={() => close(false)}>
                            {__('Done')}
                        </Button>
                    ) : (
                        <>
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => close(false)}
                            >
                                {__('Cancel')}
                            </Button>
                            {request && (
                                <Button
                                    disabled={sending}
                                    type="button"
                                    onClick={() => void send()}
                                >
                                    {__('The numbers match, add it')}
                                </Button>
                            )}
                        </>
                    )}
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
