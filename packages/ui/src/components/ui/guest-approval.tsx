import * as React from 'react';
import { useForm, useWatch } from 'react-hook-form';

import type { GuestDecision, IGuestPage } from '@busypeople/lib/guests/client';
import {
    Alert,
    AlertDescription,
    AlertTitle,
} from '@busypeople/ui/components/alert';
import { Button } from '@busypeople/ui/components/button';
import {
    Form,
    FormRootError,
    FormSubmit,
    FormTextarea,
} from '@busypeople/ui/components/form';
import type { IGuestDecisionRefusal } from '@busypeople/ui/hooks/guests/use-page';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import {
    guestApprovalSchema,
    type IGuestApprovalValues,
} from '@busypeople/ui/lib/guest-approval-schema';
import { cn } from '@busypeople/ui/lib/utils';

import { zodResolver } from '@hookform/resolvers/zod';
import {
    Check,
    LoaderCircle,
    MessageSquareWarning,
    TriangleAlert,
} from 'lucide-react';
import { DateTime } from 'luxon';

interface IGuestApprovalProps {
    /**
     * Decides on the version shown: null once done, else why not.
     * `changed`: the newer version is shown in its place.
     */
    onDecide: (
        decision: GuestDecision,
        note: null | string,
    ) => Promise<IGuestDecisionRefusal | null>;
    page: Pick<IGuestPage, 'approval' | 'can_approve' | 'version'>;
}

const EMPTY: IGuestApprovalValues = { decision: 'approved', note: '' };

/**
 * The decision on a page of someone outside the workspace: they approve it,
 * with a note if they want, or request changes, with a note telling which.
 * It's for the version they read: a newer one is decided on again. Nothing
 * for who may not decide.
 */
function GuestApproval({ onDecide, page }: IGuestApprovalProps) {
    const { __, locale } = useI18N();
    const { approval, can_approve, version } = page;
    const current = approval?.version === version ? approval : null;
    const [editing, setEditing] = React.useState(false);
    // Decided while a newer version was saved: read it, then again.
    const [conflict, setConflict] = React.useState(false);
    const [refused, setRefused] = React.useState(false);
    const schema = React.useMemo(
        () => guestApprovalSchema(__('Tell what should change.')),
        [__],
    );
    const form = useForm<IGuestApprovalValues>({
        defaultValues: EMPTY,
        resolver: zodResolver(schema),
    });
    const { isSubmitting } = form.formState;
    const pressed = useWatch({ control: form.control, name: 'decision' });

    const submit = async ({ decision, note }: IGuestApprovalValues) => {
        const refusal = await onDecide(decision, note.trim() || null);
        setConflict(refusal?.failure === 'changed');
        if (!refusal) {
            setEditing(false);
            // The next version is decided on with a note of its own.
            form.reset(EMPTY);
            return;
        }
        if (refusal.note) {
            form.setError(
                'note',
                { message: refusal.note },
                { shouldFocus: true },
            );
            return;
        }
        switch (refusal.failure) {
            case 'cannot_approve':
                setRefused(true);
                return;
            case 'changed':
                return;
            case 'too_many':
                form.setError('root', {
                    message: __(
                        'Too many attempts. Wait a moment, then try again.',
                    ),
                });
                return;
            default:
                form.setError('root', {
                    message: __(
                        'Your decision could not be sent. Please try again.',
                    ),
                });
        }
    };

    if (!can_approve && !current && !refused) return null;

    const open = can_approve && (!current || editing);
    const requested = current?.decision === 'changes_requested';
    const dateOf = (iso: string) =>
        DateTime.fromISO(iso)
            .setLocale(locale.luxonCode)
            .toLocaleString(DateTime.DATETIME_MED);
    /** What a button that decides has: busy only when it's the one pressed. */
    const deciding = (decision: GuestDecision) => {
        const busy = isSubmitting && pressed === decision;
        return {
            'aria-busy': busy || undefined,
            icon: busy && <LoaderCircle className={cn('animate-spin')} />,
            // Before the form is submitted, by the same click.
            onClick: () => form.setValue('decision', decision),
        };
    };
    const { icon: approving, ...approve } = deciding('approved');
    const { icon: requesting, ...request } = deciding('changes_requested');
    return (
        <section
            aria-label={__('Your decision')}
            className={cn(
                'border',
                'flex',
                'flex-col',
                'gap-4',
                'mx-3',
                'p-4',
                'rounded-md',
            )}
            data-slot="guest-approval"
        >
            {!can_approve && refused && (
                <Alert variant="warning">
                    <TriangleAlert />
                    <AlertDescription>
                        {__(
                            'You can no longer approve this page or request changes.',
                        )}
                    </AlertDescription>
                </Alert>
            )}
            {open && (conflict || (approval && !current)) && (
                <Alert variant="warning">
                    <TriangleAlert />
                    <AlertDescription>
                        {conflict
                            ? __(
                                  'This page changed while you were reading. The new version is shown: read it, then approve it or request changes.',
                              )
                            : approval?.decision === 'changes_requested'
                              ? __(
                                    'You requested changes on an earlier version of this page. Read this one, then approve it or request changes.',
                                )
                              : __(
                                    'You approved an earlier version of this page. Read this one, then approve it or request changes.',
                                )}
                    </AlertDescription>
                </Alert>
            )}
            {current && !open && (
                <Alert
                    data-decision={current.decision}
                    variant={requested ? 'warning' : 'success'}
                >
                    {requested ? <MessageSquareWarning /> : <Check />}
                    <AlertTitle>
                        {requested
                            ? __(
                                  'You requested changes on %s',
                                  dateOf(current.created_at),
                              )
                            : __(
                                  'You approved this page on %s',
                                  dateOf(current.created_at),
                              )}
                    </AlertTitle>
                    {current.note && (
                        <AlertDescription
                            className={cn(
                                'whitespace-pre-wrap',
                                'wrap-anywhere',
                            )}
                        >
                            {current.note}
                        </AlertDescription>
                    )}
                </Alert>
            )}
            {current && can_approve && !editing && (
                <Button
                    className={cn('self-start')}
                    type="button"
                    variant="outline"
                    onClick={() => {
                        form.reset({ ...EMPTY, note: current.note ?? '' });
                        setEditing(true);
                    }}
                >
                    {__('Change my decision')}
                </Button>
            )}
            {open && (
                <Form
                    className={cn('flex', 'flex-col', 'gap-4')}
                    form={form}
                    onSubmit={submit}
                >
                    <FormRootError />
                    <FormTextarea
                        control={form.control}
                        description={__(
                            'Optional to approve, needed to request changes. The members see it with your name and your email address.',
                        )}
                        label={__('Note')}
                        name="note"
                    />
                    <div className={cn('flex', 'flex-wrap', 'gap-2')}>
                        <FormSubmit {...approve}>
                            {approving}
                            {__('Approve this page')}
                        </FormSubmit>
                        <FormSubmit {...request} variant="outline">
                            {requesting}
                            {__('Request changes')}
                        </FormSubmit>
                        {current && (
                            <Button
                                disabled={isSubmitting}
                                type="button"
                                variant="ghost"
                                onClick={() => setEditing(false)}
                            >
                                {__('Cancel')}
                            </Button>
                        )}
                    </div>
                </Form>
            )}
        </section>
    );
}

export { GuestApproval };
