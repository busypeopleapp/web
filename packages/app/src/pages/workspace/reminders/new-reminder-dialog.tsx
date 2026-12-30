import { useId, useState } from 'react';
import { useForm } from 'react-hook-form';

import {
    isMoved,
    isPast,
    newReminderDefaults,
    reminderSchema,
    reminderValues,
    type ReminderValues,
    toReminderInput,
    toReminderPatch,
} from '@busypeople/app/pages/workspace/reminders/new-reminder-schema';
import { usePostReminder } from '@busypeople/app/pages/workspace/reminders/use-post-reminder';
import { describeError } from '@busypeople/lib/error/describe';
import {
    isConflictError,
    isNotFoundError,
} from '@busypeople/lib/error/service.error';
import { setServiceErrors } from '@busypeople/lib/form/set-service-errors';
import { REMINDER_TITLE_MAX } from '@busypeople/lib/reminders/text';
import { formatClock } from '@busypeople/lib/time/clock';
import type { DocumentsReminderOutput } from '@busypeople/server/client/api';
import { Button } from '@busypeople/ui/components/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '@busypeople/ui/components/dialog';
import {
    Form,
    FormDatePicker,
    FormField,
    FormInput,
    FormRootError,
    FormSubmit,
    FormTextarea,
} from '@busypeople/ui/components/form';
import { User } from '@busypeople/ui/components/user';
import { WorkspaceUserPicker } from '@busypeople/ui/components/workspace-user-picker';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAuth from '@busypeople/ui/hooks/auth/use';
import useTimeZone from '@busypeople/ui/hooks/auth/use-time-zone';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import { rereadReminders } from '@busypeople/ui/hooks/reminders/use-version';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

import { zodResolver } from '@hookform/resolvers/zod';
import { DateTime } from 'luxon';
import { toast } from 'sonner';

/**
 * Sets a reminder by hand, without a chat: for the user or another member,
 * a title, maybe a description, a day and maybe a time. With `reminder`,
 * edits this one instead (its text and date), sending only what changed;
 * one of a private chat (`withoutText`) has no text. `onSaved` says for
 * whom it is, to show it where it lands.
 */
export function ReminderDialog({
    onOpenChange,
    onSaved,
    open,
    reminder,
    withoutText = false,
}: {
    onOpenChange: (open: boolean) => void;
    onSaved: (forOther: boolean) => void;
    open: boolean;
    reminder?: DocumentsReminderOutput;
    withoutText?: boolean;
}) {
    const { __, __p, locale } = useI18N();
    const timeHintId = useId();
    const { documents: api, workspaces: workspacesApi } = useAPI();
    const { workspace } = useWorkspace();
    const { user } = useAuth();
    const { getLogger } = useLogger();
    const zone = useTimeZone();
    const post = usePostReminder();
    const workspaceId = workspace?.id ?? '';
    const defaults = () =>
        reminder
            ? reminderValues(reminder, zone)
            : newReminderDefaults(DateTime.now().setZone(zone));
    // What an edit started from, whatever is read again meanwhile.
    const [before] = useState(defaults);
    const form = useForm<ReminderValues>({
        defaultValues: before,
        resolver: zodResolver(reminderSchema(reminder?.source === 'chat')),
    });

    const close = (next: boolean) => {
        if (!next && !reminder) form.reset(defaults());
        onOpenChange(next);
    };

    const onSubmit = async (values: ReminderValues) => {
        // An edit of the text alone keeps the date, whatever it is.
        const moved = !reminder || isMoved(before, values);
        if (moved && isPast(values, zone, DateTime.now())) {
            form.setError('root', {
                message: __('This time is already past.'),
            });
            return;
        }
        try {
            if (reminder) {
                const patch = toReminderPatch(before, values, zone);
                if (patch) {
                    await api.documentsRemindersReminderIdPatch(
                        workspaceId,
                        reminder.id,
                        patch,
                    );
                    toast.success(__('Reminder changed'));
                }
            } else {
                await post(toReminderInput(values, zone));
                toast.success(__('Reminder set'));
            }
            onSaved(!!values.for);
            close(false);
        } catch (err) {
            getLogger('@busypeople/app/pages/workspace/reminders:form').debug(
                'failed to save a reminder',
                describeError(err),
            );
            if (reminder && isNotFoundError(err)) {
                toast.error(__('This reminder is no longer available.'));
                rereadReminders();
                close(false);
            } else if (reminder && isConflictError(err)) {
                form.setError('root', {
                    message: __('This reminder was already sent.'),
                });
            } else if (!setServiceErrors(form, err)) {
                form.setError('root', {
                    message: reminder
                        ? __('The reminder could not be changed.')
                        : __('The reminder could not be set.'),
                });
            }
        }
    };

    return (
        <Dialog open={open} onOpenChange={close}>
            <DialogContent className={cn('sm:max-w-md')}>
                <DialogHeader>
                    <DialogTitle>
                        {reminder
                            ? __('Edit the reminder')
                            : __('Set a reminder')}
                    </DialogTitle>
                    <DialogDescription>
                        {withoutText
                            ? __(
                                  'Reminders in private chats don’t include text.',
                              )
                            : reminder
                              ? __('You get a notification at that time.')
                              : __(
                                    'A notification comes at that time, to you or to someone else.',
                                )}
                    </DialogDescription>
                </DialogHeader>
                <Form
                    className={cn('flex', 'flex-col', 'gap-4')}
                    form={form}
                    onSubmit={onSubmit}
                >
                    <FormRootError />
                    {!reminder && (
                        <FormField
                            control={form.control}
                            label={__p('reminder', 'For')}
                            name="for"
                        >
                            {({ field, id }) =>
                                field.value ? (
                                    <div
                                        className={cn(
                                            'flex',
                                            'gap-2',
                                            'items-center',
                                            'text-sm',
                                        )}
                                    >
                                        <User
                                            api={workspacesApi}
                                            id={field.value}
                                            workspaceId={workspaceId}
                                        />
                                        <Button
                                            size="sm"
                                            type="button"
                                            variant="link"
                                            onClick={() => field.onChange(null)}
                                        >
                                            {__('Remind me instead')}
                                        </Button>
                                    </div>
                                ) : (
                                    <div
                                        className={cn(
                                            'flex',
                                            'flex-col',
                                            'gap-1',
                                        )}
                                    >
                                        <p className={cn('text-sm')}>
                                            {__('You')}
                                        </p>
                                        <WorkspaceUserPicker
                                            exclude={user ? [user.id] : []}
                                            id={id}
                                            kind="person"
                                            placeholder={__('Or someone else…')}
                                            onPicked={(m) =>
                                                field.onChange(m.user_id)
                                            }
                                        />
                                    </div>
                                )
                            }
                        </FormField>
                    )}
                    {!withoutText && (
                        <>
                            <FormInput
                                autoComplete="off"
                                control={form.control}
                                countTo={REMINDER_TITLE_MAX}
                                label={__p('reminder', 'Title')}
                                name="note"
                                required={reminder?.source !== 'chat'}
                            />
                            <FormTextarea
                                control={form.control}
                                controlClassName={cn('max-h-60')}
                                label={__p('reminder', 'Description')}
                                name="description"
                                rows={4}
                            />
                        </>
                    )}
                    <div className={cn('flex', 'flex-col', 'gap-2')}>
                        <div className={cn('gap-3', 'grid', 'grid-cols-2')}>
                            <FormDatePicker
                                control={form.control}
                                label={__p('reminder', 'Day')}
                                name="date"
                                required
                            />
                            <FormInput
                                control={form.control}
                                describedBy={timeHintId}
                                label={__p('reminder', 'Time')}
                                name="time"
                                type="time"
                            />
                        </div>
                        <p
                            className={cn('text-muted-foreground', 'text-sm')}
                            id={timeHintId}
                        >
                            {__(
                                'Without a time, the reminder comes at %s.',
                                formatClock(
                                    '09:00',
                                    locale?.luxonCode ?? 'en-US',
                                ),
                            )}
                        </p>
                    </div>
                    <FormSubmit>
                        {reminder ? __('Save') : __('Set the reminder')}
                    </FormSubmit>
                </Form>
            </DialogContent>
        </Dialog>
    );
}
