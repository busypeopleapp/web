import { useForm } from 'react-hook-form';

import {
    isPast,
    newReminderDefaults,
    newReminderSchema,
    type NewReminderValues,
    toReminderInput,
} from '@busypeople/app/pages/workspace/reminders/new-reminder-schema';
import { describeError } from '@busypeople/lib/error/describe';
import { setServiceErrors } from '@busypeople/lib/form/set-service-errors';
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
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

import { zodResolver } from '@hookform/resolvers/zod';
import { DateTime } from 'luxon';
import { toast } from 'sonner';

/**
 * Sets a reminder by hand, without a chat: for the user or another member,
 * what to remind of, a day and maybe a time. `onSet` says for whom (null:
 * the user), to show it where it lands.
 */
export function NewReminderDialog({
    onOpenChange,
    onSet,
    open,
}: {
    onOpenChange: (open: boolean) => void;
    onSet: (forOther: boolean) => void;
    open: boolean;
}) {
    const { __, __p } = useI18N();
    const { documents: api, workspaces: workspacesApi } = useAPI();
    const { workspace } = useWorkspace();
    const { user } = useAuth();
    const { getLogger } = useLogger();
    const zone = useTimeZone();
    const workspaceId = workspace?.id ?? '';
    const form = useForm<NewReminderValues>({
        defaultValues: newReminderDefaults(DateTime.now().setZone(zone)),
        resolver: zodResolver(newReminderSchema),
    });

    const close = (next: boolean) => {
        if (!next)
            form.reset(newReminderDefaults(DateTime.now().setZone(zone)));
        onOpenChange(next);
    };

    const onSubmit = async (values: NewReminderValues) => {
        if (isPast(values, zone, DateTime.now())) {
            form.setError('root', {
                message: __('This time is already past.'),
            });
            return;
        }
        try {
            await api.documentsRemindersPost(
                workspaceId,
                toReminderInput(values, zone),
            );
            toast.success(__('Reminder set'));
            onSet(!!values.for);
            close(false);
        } catch (err) {
            getLogger('@busypeople/app/pages/workspace/reminders:new').debug(
                'failed to set a reminder',
                describeError(err),
            );
            if (!setServiceErrors(form, err)) {
                form.setError('root', {
                    message: __('The reminder could not be set.'),
                });
            }
        }
    };

    return (
        <Dialog open={open} onOpenChange={close}>
            <DialogContent className={cn('sm:max-w-md')}>
                <DialogHeader>
                    <DialogTitle>{__('Set a reminder')}</DialogTitle>
                    <DialogDescription>
                        {__(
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
                                    className={cn('flex', 'flex-col', 'gap-1')}
                                >
                                    <p className={cn('text-sm')}>{__('You')}</p>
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
                    <FormTextarea
                        control={form.control}
                        label={__p('reminder', 'What about')}
                        name="note"
                        required
                    />
                    <div className={cn('gap-3', 'grid', 'grid-cols-2')}>
                        <FormDatePicker
                            control={form.control}
                            label={__p('reminder', 'Day')}
                            name="date"
                            required
                        />
                        <FormInput
                            control={form.control}
                            description={__('Empty: 9:00')}
                            label={__p('reminder', 'Time')}
                            name="time"
                            type="time"
                        />
                    </div>
                    <FormSubmit>{__('Set the reminder')}</FormSubmit>
                </Form>
            </DialogContent>
        </Dialog>
    );
}
