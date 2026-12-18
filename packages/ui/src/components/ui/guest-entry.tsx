import * as React from 'react';
import { useForm } from 'react-hook-form';

import type { IGuestInvitation } from '@busypeople/lib/guests/client';
import { Button } from '@busypeople/ui/components/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@busypeople/ui/components/card';
import {
    Form,
    FormField,
    FormRootError,
    FormSubmit,
} from '@busypeople/ui/components/form';
import { Input } from '@busypeople/ui/components/input';
import type {
    IGuestEntry,
    IGuestRefusal,
} from '@busypeople/ui/hooks/guests/use-session';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import {
    guestCodeSchema,
    type GuestCodeValues,
    guestNameSchema,
    type GuestNameValues,
} from '@busypeople/ui/lib/guest-entry-schema';
import { cn } from '@busypeople/ui/lib/utils';

import { zodResolver } from '@hookform/resolvers/zod';
import { DateTime } from 'luxon';

interface IGuestEntryProps extends Pick<
    IGuestEntry,
    'sendCode' | 'setName' | 'verify'
> {
    invitation: IGuestInvitation;
    /** The code was accepted: only the name is missing. */
    verified: boolean;
}

/**
 * How someone outside the workspace enters, from the link of a page or a
 * call: a code sent to their email, then their name. Nothing is sent until
 * they ask for it (mail scanners open links too).
 */
function GuestEntry({
    invitation,
    sendCode,
    setName,
    verified,
    verify,
}: IGuestEntryProps) {
    const { __ } = useI18N();
    // Entering the code; `resendIn`: the wait before another one.
    const [sent, setSent] = React.useState<null | { resendIn: number }>(null);

    return (
        <Card data-slot="guest-entry">
            <CardHeader>
                <CardTitle className={cn('wrap-anywhere')}>
                    <h1>
                        {invitation.kind === 'call'
                            ? __('%s invites you to a call', invitation.inviter)
                            : __(
                                  '%s invites you to read a page',
                                  invitation.inviter,
                              )}
                    </h1>
                </CardTitle>
                <CardDescription>
                    {__('Invitation from %s', invitation.workspace)}
                </CardDescription>
            </CardHeader>
            <CardContent>
                {verified ? (
                    <NameStep setName={setName} />
                ) : sent ? (
                    <CodeStep
                        invitation={invitation}
                        resendIn={sent.resendIn}
                        sendCode={sendCode}
                        verify={verify}
                    />
                ) : (
                    <SendStep
                        email={invitation.email}
                        sendCode={sendCode}
                        onSent={(resendIn) => setSent({ resendIn })}
                    />
                )}
            </CardContent>
        </Card>
    );
}

/** What to say of a refusal that isn't about the code itself. */
function useRefusalText(): (refusal: IGuestRefusal) => string {
    const { __, locale } = useI18N();
    return ({ failure, retryIn }) =>
        failure !== 'too_many'
            ? __('An error occurred, please try again.')
            : retryIn
              ? __(
                    'Too many codes were asked for. You can ask for another one %s.',
                    DateTime.now()
                        .plus({ seconds: retryIn })
                        .setLocale(locale.luxonCode)
                        .toRelative() ?? '',
                )
              : __('Too many attempts. Wait a moment, then try again.');
}

/**
 * The wait before another code, in seconds, after one was asked for: sent,
 * or refused as one was sent less than a minute ago (it still works).
 * Null: refused for another reason.
 */
function waitOf(res: IGuestRefusal | number): null | number {
    if (typeof res === 'number') return res;
    return res.failure === 'too_many' && res.retryIn && res.retryIn <= 60
        ? res.retryIn
        : null;
}

/** Where the code will go, and the button sending it. */
function SendStep({
    email,
    onSent,
    sendCode,
}: {
    email: string;
    onSent: (resendIn: number) => void;
    sendCode: IGuestEntry['sendCode'];
}) {
    const { __ } = useI18N();
    const refusalText = useRefusalText();
    const form = useForm();

    const submit = async () => {
        const res = await sendCode();
        const wait = waitOf(res);
        if (wait !== null) onSent(wait);
        else if (typeof res !== 'number') {
            form.setError('root', { message: refusalText(res) });
        }
    };

    return (
        <Form
            className={cn('flex', 'flex-col', 'gap-4')}
            form={form}
            onSubmit={submit}
        >
            <p className={cn('text-sm', 'wrap-anywhere')}>
                {__(
                    'To check that it’s you, we send a code to %s. No account is needed.',
                    email,
                )}
            </p>
            <FormRootError />
            <div className={cn('flex', 'flex-wrap', 'gap-2')}>
                <FormSubmit>{__('Send the code')}</FormSubmit>
                <Button type="button" variant="ghost" onClick={() => onSent(0)}>
                    {__('I already have a code')}
                </Button>
            </div>
        </Form>
    );
}

/** The code received, and another one when it doesn't come or work. */
function CodeStep({
    invitation,
    resendIn,
    sendCode,
    verify,
}: {
    invitation: IGuestInvitation;
    resendIn: number;
    sendCode: IGuestEntry['sendCode'];
    verify: IGuestEntry['verify'];
}) {
    const { __, __n } = useI18N();
    const refusalText = useRefusalText();
    const { email } = invitation;
    const { length, lifetime } = invitation.code;
    const [wait, setWait] = React.useState(resendIn);
    const [resending, setResending] = React.useState(false);
    // Another code was sent from here: said until the next try.
    const [resent, setResent] = React.useState(false);
    // The code can't work any more: only another one can.
    const [dead, setDead] = React.useState(false);
    const schema = React.useMemo(() => guestCodeSchema(length), [length]);
    const form = useForm<GuestCodeValues>({
        defaultValues: { code: '' },
        resolver: zodResolver(schema),
    });
    const minutes = Math.max(1, Math.round(lifetime / 60));

    const waiting = wait > 0;
    React.useEffect(() => {
        if (!waiting) return;
        const timer = setInterval(() => setWait((s) => s - 1), 1000);
        return () => clearInterval(timer);
    }, [waiting]);

    const submit = async ({ code }: GuestCodeValues) => {
        setResent(false);
        const refusal = await verify(code);
        if (!refusal) return;
        const { attemptsLeft: left, failure } = refusal;
        const used =
            failure === 'code_used_up' ||
            (failure === 'code_wrong' && left === 0);
        if (used || failure === 'code_expired') {
            setDead(true);
            form.setError('code', {
                message: used
                    ? __('Too many wrong codes. Ask for a new one.')
                    : __('This code has expired. Ask for a new one.'),
            });
        } else if (failure === 'code_wrong') {
            const wrong = __('This code is wrong.');
            form.setError(
                'code',
                {
                    message:
                        left === null
                            ? wrong
                            : `${wrong} ${__n('%d attempt left.', '%d attempts left.', left, left)}`,
                },
                { shouldFocus: true },
            );
        } else {
            form.setError('root', { message: refusalText(refusal) });
        }
    };

    const resend = async () => {
        setResending(true);
        setResent(false);
        const res = await sendCode();
        setResending(false);
        if (typeof res !== 'number') {
            const left = waitOf(res);
            if (left !== null) setWait(left);
            else form.setError('root', { message: refusalText(res) });
            return;
        }
        // Not `reset`, which loses the field to focus.
        form.setValue('code', '');
        form.clearErrors();
        setDead(false);
        setResent(true);
        setWait(res);
        form.setFocus('code');
    };

    return (
        <Form
            className={cn('flex', 'flex-col', 'gap-4')}
            form={form}
            onSubmit={submit}
        >
            <p className={cn('text-sm', 'wrap-anywhere')}>
                {__n(
                    'Enter the code sent to %s. It works for %d minute.',
                    'Enter the code sent to %s. It works for %d minutes.',
                    minutes,
                    email,
                    minutes,
                )}
            </p>
            <FormRootError />
            <FormField
                control={form.control}
                label={__('Code received by email')}
                name="code"
                required
            >
                {({ field, id, invalid }) => (
                    <Input
                        aria-invalid={invalid}
                        autoComplete="one-time-code"
                        autoFocus
                        className={cn('max-w-40')}
                        id={id}
                        inputMode="numeric"
                        name={field.name}
                        // Typing would clear why only a new code works.
                        readOnly={dead}
                        ref={field.ref}
                        spellCheck={false}
                        value={field.value}
                        onBlur={field.onBlur}
                        onChange={(e) => field.onChange(e.target.value)}
                    />
                )}
            </FormField>
            <p
                className={cn(
                    'empty:hidden',
                    'text-muted-foreground',
                    'text-sm',
                )}
                role="status"
            >
                {resent &&
                    __(
                        'A new code was sent. The previous one no longer works.',
                    )}
            </p>
            <div className={cn('flex', 'flex-wrap', 'gap-2')}>
                <FormSubmit disabled={dead}>{__('Verify')}</FormSubmit>
                <Button
                    disabled={waiting || resending}
                    type="button"
                    variant="outline"
                    onClick={() => void resend()}
                >
                    {waiting
                        ? __n(
                              'New code in %d second',
                              'New code in %d seconds',
                              wait,
                              wait,
                          )
                        : __('Send a new code')}
                </Button>
            </div>
            <p className={cn('text-muted-foreground', 'text-xs')}>
                {__('Nothing received? Check your spam folder.')}
            </p>
        </Form>
    );
}

/** The name the members will see. */
function NameStep({ setName }: { setName: IGuestEntry['setName'] }) {
    const { __ } = useI18N();
    const refusalText = useRefusalText();
    const form = useForm<GuestNameValues>({
        defaultValues: { name: '' },
        resolver: zodResolver(guestNameSchema),
    });

    const submit = async ({ name }: GuestNameValues) => {
        const refusal = await setName(name);
        if (refusal) {
            form.setError('root', { message: refusalText(refusal) });
        }
    };

    return (
        <Form
            className={cn('flex', 'flex-col', 'gap-4')}
            form={form}
            onSubmit={submit}
        >
            <FormRootError />
            <FormField
                control={form.control}
                label={__('Your name')}
                name="name"
                required
            >
                {({ field, id, invalid }) => (
                    <Input
                        aria-invalid={invalid}
                        autoComplete="name"
                        autoFocus
                        id={id}
                        name={field.name}
                        ref={field.ref}
                        value={field.value}
                        onBlur={field.onBlur}
                        onChange={(e) => field.onChange(e.target.value)}
                    />
                )}
            </FormField>
            <p className={cn('text-muted-foreground', 'text-sm')}>
                {__('The people of the workspace will see it.')}
            </p>
            <FormSubmit className={cn('self-start')}>
                {__('Continue')}
            </FormSubmit>
        </Form>
    );
}

export { GuestEntry, type IGuestEntryProps };
