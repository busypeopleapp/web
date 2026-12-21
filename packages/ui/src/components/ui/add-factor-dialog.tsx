import * as React from 'react';
import { useForm } from 'react-hook-form';

import { describeError } from '@busypeople/lib/error/describe';
import {
    isForbiddenError,
    isMfaInvalidError,
    isNotFoundError,
} from '@busypeople/lib/error/service.error';
import { setServiceErrors } from '@busypeople/lib/form/set-service-errors';
import {
    type SecurityKeyNameValues,
    securityKeyNameSchema,
    type TotpConfirmValues,
    totpConfirmSchema,
} from '@busypeople/lib/mfa/forms';
import {
    createCredential,
    isKeyAlreadyAddedError,
    isWebAuthnSupported,
} from '@busypeople/lib/webauthn/ceremony';
import type {
    MfaConfirmOutput,
    MfaEnrollmentOutput,
} from '@busypeople/server/client/api';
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
    FormField,
    FormInput,
    FormRootError,
    FormSubmit,
} from '@busypeople/ui/components/form';
import { Input } from '@busypeople/ui/components/input';
import { QrCode } from '@busypeople/ui/components/qr-code';
import { RecoveryCodes } from '@busypeople/ui/components/recovery-codes';
import useAPI from '@busypeople/ui/hooks/api/use';
import useRecentAuth from '@busypeople/ui/hooks/auth/use-recent-auth';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useTransport from '@busypeople/ui/hooks/transport/use';
import { cn } from '@busypeople/ui/lib/utils';

import { zodResolver } from '@hookform/resolvers/zod';

/** The kind of second factor added. */
export type FactorKind = 'totp' | 'webauthn';

interface IAddFactorDialogProps {
    /** What is added; the dialog is open while set. */
    kind: FactorKind | null;
    /** Added: the factor (and, with the first one, the recovery codes). */
    onAdded?: (res: MfaConfirmOutput) => void;
    /**
     * Closed after a factor was added, its recovery codes (if any) seen:
     * the moment to read the session again (it lifts a restriction).
     */
    onDone?: () => void;
    onOpenChange: (open: boolean) => void;
}

const LOGGER = '@busypeople/ui/components/add-factor-dialog';

/**
 * Adds a second factor: an authenticator app (its QR code, or its secret
 * to type, then a code it shows), or a security key or passkey (named,
 * then created by the browser). The first factor comes with recovery
 * codes, shown once before it closes. Changing the factors needs a recent
 * sign-in: the user confirms it is them first when asked.
 */
function AddFactorDialog({
    kind,
    onAdded,
    onDone,
    onOpenChange,
}: IAddFactorDialogProps) {
    const { __ } = useI18N();
    const { dialog: reauth, run } = useRecentAuth();
    // The recovery codes of the first factor, shown before closing.
    const [codes, setCodes] = React.useState<null | string[]>(null);
    const added = React.useRef(false);

    const close = () => {
        const done = added.current;
        added.current = false;
        setCodes(null);
        onOpenChange(false);
        if (done) onDone?.();
    };
    const onFactor = (res: MfaConfirmOutput) => {
        added.current = true;
        onAdded?.(res);
        if (res.recovery_codes?.length) setCodes(res.recovery_codes);
        else close();
    };

    return (
        <>
            <Dialog
                open={kind !== null}
                onOpenChange={(open) => !open && close()}
            >
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>
                            {codes
                                ? __('Save your recovery codes')
                                : kind === 'webauthn'
                                  ? __('Add a security key')
                                  : __('Add an authenticator app')}
                        </DialogTitle>
                        <DialogDescription>
                            {codes
                                ? __(
                                      'Your second factor is set up. If you lose it, a recovery code signs you in instead.',
                                  )
                                : kind === 'webauthn'
                                  ? __(
                                        'A security key, or a passkey on this device or your phone, confirms it is you when you sign in.',
                                    )
                                  : __(
                                        'An app on your phone (such as Google Authenticator, Microsoft Authenticator or 1Password) shows a new code every 30 seconds.',
                                    )}
                        </DialogDescription>
                    </DialogHeader>
                    {codes ? (
                        <>
                            <RecoveryCodes codes={codes} />
                            <DialogFooter>
                                <Button type="button" onClick={close}>
                                    {__('I saved them')}
                                </Button>
                            </DialogFooter>
                        </>
                    ) : kind === 'webauthn' ? (
                        <SecurityKeyStep
                            run={run}
                            onAdded={onFactor}
                            onCancel={close}
                        />
                    ) : kind === 'totp' ? (
                        <TotpStep
                            run={run}
                            onAdded={onFactor}
                            onCancel={close}
                        />
                    ) : null}
                </DialogContent>
            </Dialog>
            {reauth}
        </>
    );
}

interface IStepProps {
    onAdded: (res: MfaConfirmOutput) => void;
    onCancel: () => void;
    /** Runs an action needing a recent sign-in (useRecentAuth). */
    run: ReturnType<typeof useRecentAuth>['run'];
}

/** An authenticator app: its QR code or secret, then a code it shows. */
function TotpStep({ onAdded, onCancel, run }: IStepProps) {
    const { __ } = useI18N();
    const { users } = useAPI();
    const { getLogger } = useLogger();
    const [enrollment, setEnrollment] =
        React.useState<MfaEnrollmentOutput | null>(null);
    const [problem, setProblem] = React.useState<
        'expired' | 'failed' | 'off' | null
    >(null);
    const form = useForm<TotpConfirmValues>({
        defaultValues: { code: '', name: '' },
        resolver: zodResolver(totpConfirmSchema),
    });

    const start = React.useCallback(async () => {
        setProblem(null);
        setEnrollment(null);
        try {
            const res = await run(() => users.usersMeMfaTotpPost());
            // Not confirmed it was them: nothing to add.
            if (!res) {
                onCancel();
                return;
            }
            setEnrollment(res.data);
        } catch (err) {
            getLogger(LOGGER).debug(
                'could not start adding an app',
                describeError(err),
            );
            setProblem(isForbiddenError(err) ? 'off' : 'failed');
        }
    }, [getLogger, onCancel, run, users]);

    // Started once, when shown.
    const started = React.useRef(false);
    React.useEffect(() => {
        if (started.current) return;
        started.current = true;
        void start();
    }, [start]);

    const onSubmit = async (values: TotpConfirmValues) => {
        if (!enrollment) return;
        try {
            const res = await run(() =>
                users.usersMeMfaTotpConfirmPost({
                    ceremony: enrollment.ceremony,
                    code: values.code,
                    name: values.name || undefined,
                }),
            );
            if (res) onAdded(res.data);
        } catch (err) {
            getLogger(LOGGER).debug('could not add an app', describeError(err));
            if (isMfaInvalidError(err)) {
                form.setError('code', {
                    message: __(
                        'This code does not match. Enter the code the app shows now.',
                    ),
                });
            } else if (isNotFoundError(err)) {
                setProblem('expired');
            } else if (isForbiddenError(err)) {
                setProblem('off');
            } else if (!setServiceErrors(form, err)) {
                form.setError('root', {
                    message: __('An error occurred, please try again.'),
                });
            }
        }
    };

    if (problem) {
        return (
            <ProblemStep problem={problem} onCancel={onCancel} onRetry={start}>
                {problem === 'off'
                    ? __('Authenticator apps are turned off on this instance.')
                    : undefined}
            </ProblemStep>
        );
    }
    if (!enrollment) {
        return (
            <p className={cn('text-muted-foreground', 'text-sm')}>
                {__('Loading…')}
            </p>
        );
    }

    return (
        <Form
            className={cn('flex', 'flex-col', 'gap-4')}
            form={form}
            onSubmit={onSubmit}
        >
            <div className={cn('flex', 'flex-col', 'gap-3', 'items-center')}>
                <p className={cn('self-start', 'text-sm')}>
                    {__('Scan this QR code with the app:')}
                </p>
                <QrCode
                    label={__('QR code to add BusyPeople to your app')}
                    value={enrollment.uri}
                />
                <p
                    className={cn(
                        'self-start',
                        'text-muted-foreground',
                        'text-sm',
                    )}
                >
                    {__('Or type this key in the app:')}
                </p>
                <code
                    className={cn(
                        'bg-muted',
                        'break-all',
                        'font-mono',
                        'px-3',
                        'py-2',
                        'rounded-md',
                        'select-all',
                        'self-stretch',
                        'text-center',
                        'text-sm',
                    )}
                    data-slot="totp-secret"
                >
                    {enrollment.secret}
                </code>
            </div>
            <FormRootError />
            <FormField
                control={form.control}
                label={__('Code the app shows')}
                name="code"
                required
            >
                {({ field, id, invalid }) => (
                    <Input
                        aria-invalid={invalid}
                        autoComplete="one-time-code"
                        id={id}
                        inputMode="numeric"
                        name={field.name}
                        ref={field.ref}
                        value={field.value}
                        onBlur={field.onBlur}
                        onChange={(e) => field.onChange(e.target.value)}
                    />
                )}
            </FormField>
            <FormInput
                control={form.control}
                label={__('Name (optional)')}
                name="name"
                placeholder={__('Authenticator app')}
            />
            <DialogFooter>
                <Button type="button" variant="outline" onClick={onCancel}>
                    {__('Cancel')}
                </Button>
                <FormSubmit>{__('Add the app')}</FormSubmit>
            </DialogFooter>
        </Form>
    );
}

/** A security key or passkey: named, then created by the browser. */
function SecurityKeyStep({ onAdded, onCancel, run }: IStepProps) {
    const { __ } = useI18N();
    const { users } = useAPI();
    const { getLogger } = useLogger();
    // Off the workspace's address, the ceremony fails even where the
    // page has `PublicKeyCredential`: added in the browser instead.
    const { authInBrowser } = useTransport();
    const supported = !authInBrowser && isWebAuthnSupported();
    const form = useForm<SecurityKeyNameValues>({
        defaultValues: { name: '' },
        resolver: zodResolver(securityKeyNameSchema),
    });

    const onSubmit = async (values: SecurityKeyNameValues) => {
        try {
            const options = await run(() =>
                users.usersMeMfaWebauthnOptionsPost(),
            );
            // Not confirmed it was them: nothing to add.
            if (!options) return;
            const credential = await createCredential(options.data.options);
            // Closed the browser's dialog: back, quietly.
            if (!credential) return;
            const res = await run(() =>
                users.usersMeMfaWebauthnPost({
                    ceremony: options.data.ceremony,
                    credential,
                    name: values.name || undefined,
                }),
            );
            if (res) onAdded(res.data);
        } catch (err) {
            getLogger(LOGGER).debug(
                'could not add a security key',
                describeError(err),
            );
            const message = isKeyAlreadyAddedError(err)
                ? __('This security key is already added.')
                : isMfaInvalidError(err)
                  ? __(
                        'This security key could not be added: it may be added already.',
                    )
                  : isNotFoundError(err)
                    ? __('This took too long. Try again.')
                    : isForbiddenError(err)
                      ? __('Security keys are turned off on this instance.')
                      : null;
            if (message) {
                form.setError('root', { message });
            } else if (!setServiceErrors(form, err)) {
                form.setError('root', {
                    message: __(
                        'Your security key could not be used. Try again.',
                    ),
                });
            }
        }
    };

    return (
        <Form
            className={cn('flex', 'flex-col', 'gap-4')}
            form={form}
            onSubmit={onSubmit}
        >
            {!supported && (
                <Alert variant="warning">
                    <AlertDescription>
                        {authInBrowser
                            ? __(
                                  'Add it in your browser, on the Security page of your workspace.',
                              )
                            : __(
                                  'This browser cannot use security keys or passkeys.',
                              )}
                    </AlertDescription>
                </Alert>
            )}
            <FormRootError />
            <FormInput
                control={form.control}
                label={__('Name (optional)')}
                name="name"
                placeholder={__('Security key')}
            />
            <p className={cn('text-muted-foreground', 'text-sm')}>
                {__(
                    'Your browser then asks for your key: insert or touch it, or choose a passkey.',
                )}
            </p>
            <DialogFooter>
                <Button type="button" variant="outline" onClick={onCancel}>
                    {__('Cancel')}
                </Button>
                <FormSubmit disabled={!supported}>
                    {__('Add the key')}
                </FormSubmit>
            </DialogFooter>
        </Form>
    );
}

/** An enrollment that could not go on: why, and what to do. */
function ProblemStep({
    children,
    onCancel,
    onRetry,
    problem,
}: React.PropsWithChildren<{
    onCancel: () => void;
    onRetry: () => Promise<void>;
    problem: 'expired' | 'failed' | 'off';
}>) {
    const { __ } = useI18N();
    return (
        <>
            <Alert variant="destructive">
                <AlertDescription>
                    {children ??
                        (problem === 'expired'
                            ? __('This setup expired. Start again.')
                            : __('An error occurred, please try again.'))}
                </AlertDescription>
            </Alert>
            <DialogFooter>
                <Button type="button" variant="outline" onClick={onCancel}>
                    {__('Close')}
                </Button>
                {problem !== 'off' && (
                    <Button type="button" onClick={() => void onRetry()}>
                        {__('Start again')}
                    </Button>
                )}
            </DialogFooter>
        </>
    );
}

export { AddFactorDialog, type IAddFactorDialogProps };
