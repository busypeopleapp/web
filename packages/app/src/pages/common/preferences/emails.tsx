import { useEffect, useMemo, useRef } from 'react';
import { useForm, useWatch } from 'react-hook-form';

import {
    defaultEmailPrefs,
    emailPrefsKey,
    emailPrefsSchema,
    type EmailPrefsValues,
    emailPrefsValues,
} from '@busypeople/app/pages/common/preferences/emails-schema';
import {
    PreferencesItem,
    PreferencesSection,
} from '@busypeople/app/pages/common/preferences/section';
import { ChatEmailsField } from '@busypeople/app/pages/workspace/chats/chat-emails-field';
import { getServiceErrorCode } from '@busypeople/lib/error/service.error';
import { setServiceErrors } from '@busypeople/lib/form/set-service-errors';
import { Form, FormField, FormInput } from '@busypeople/ui/components/form';
import { ReadOnlyNote } from '@busypeople/ui/components/read-only-note';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import {
    ToggleGroup,
    ToggleGroupItem,
} from '@busypeople/ui/components/toggle-group';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQuery from '@busypeople/ui/hooks/api/use-query';
import useAuth from '@busypeople/ui/hooks/auth/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import usePublicSettings from '@busypeople/ui/hooks/public-settings/use';
import useWorkHours from '@busypeople/ui/hooks/work-hours/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import useWorkspaceState from '@busypeople/ui/hooks/workspace/use-state';
import { cn } from '@busypeople/ui/lib/utils';

import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';

/** Typing pauses this long before a change is saved. */
const SAVE_DELAY = 700;

/**
 * The member's emails in this workspace, saved as they change: their
 * unread notifications (once a day at a time of their day, a few times a
 * day, or never) and their unread chat messages. Nothing on instances
 * that don't send emails.
 */
export function NotificationEmailsSection() {
    const { __, __p } = useI18N();
    const { notifications: api } = useAPI();
    const { workspace } = useWorkspace();
    const { user } = useAuth();
    const { hours } = useWorkHours();
    const { mailingEnabled, ready } = usePublicSettings();
    // Saved in the workspace: refused while it is read-only.
    const { readOnly } = useWorkspaceState();
    const workspaceId = workspace?.id ?? '';
    // The server's: the member's zone, else the workspace's.
    const zone = user?.time_zone || hours.time_zone;

    const schema = useMemo(
        () => emailPrefsSchema(__('Enter a time like 08:00.')),
        [__],
    );
    const form = useForm<EmailPrefsValues>({
        defaultValues: defaultEmailPrefs,
        resolver: zodResolver(schema),
    });
    const { handleSubmit, reset } = form;
    const values = useWatch({ control: form.control });
    const mode = values.mode;
    // What the server has: nothing to save while the values match it.
    const saved = useRef<null | string>(null);

    const { data, error } = useAPIQuery(
        () =>
            mailingEnabled
                ? api.notificationsEmailGet(workspaceId)
                : Promise.resolve({ data: null }),
        [api, mailingEnabled, workspaceId],
        '@busypeople/app/pages/common/preferences/emails',
    );
    useEffect(() => {
        if (!data) return;
        const loaded = emailPrefsValues(data);
        saved.current = emailPrefsKey(loaded);
        reset(loaded);
    }, [data, reset]);

    const key = emailPrefsKey({
        batched_per_day: values.batched_per_day,
        daily_time: values.daily_time ?? '',
        mode: values.mode ?? '',
    });
    useEffect(() => {
        if (readOnly || saved.current === null || key === saved.current) {
            return;
        }
        const save = async (next: EmailPrefsValues) => {
            try {
                await api.notificationsEmailPut(workspaceId, next);
                saved.current = emailPrefsKey(next);
                toast.success(__('Notification emails saved.'));
            } catch (err) {
                // Errors on fields stay on them; the toast says it failed.
                setServiceErrors(form, err);
                toast.error(__('The settings could not be saved.'));
            }
        };
        // Invalid values show their message and wait for a fix.
        const timer = window.setTimeout(
            () => void handleSubmit(save)(),
            SAVE_DELAY,
        );
        return () => window.clearTimeout(timer);
    }, [__, api, form, handleSubmit, key, readOnly, workspaceId]);

    // Only batched emails wait: for a while after the notification, and
    // for the member to be offline. The daily one leaves at its time.
    let modeDescription: string | undefined;
    if (mode === 'daily') {
        modeDescription = __(
            'All the notifications you haven’t read, in one email a day. It is sent at its time, even if you’re online.',
        );
    } else if (mode === 'batched') {
        modeDescription = __(
            'A notification is emailed once it has stayed unread for 15 minutes, and never while you’re online.',
        );
    }

    // The instance doesn't send emails: nothing to set.
    if (
        (ready && !mailingEnabled) ||
        getServiceErrorCode(error) === 'NoMailing'
    ) {
        return null;
    }

    return (
        <PreferencesSection
            description={__(
                'What you missed in this workspace, sent to you by email.',
            )}
            id="emails"
            title={__('Notification emails')}
        >
            {/* A read-only workspace: shown, every control disabled. */}
            <fieldset className={cn('min-w-0')} disabled={readOnly}>
                {readOnly && <ReadOnlyNote className={cn('justify-start')} />}
                <PreferencesItem>
                    {!data && !error ? (
                        <Skeleton className={cn('h-24', 'w-full')} />
                    ) : (
                        <Form
                            className={cn('flex', 'flex-col', 'gap-4')}
                            form={form}
                            onSubmit={() => undefined}
                        >
                            <FormField
                                control={form.control}
                                description={modeDescription}
                                label={__('Notifications')}
                                name="mode"
                            >
                                {({ field, id }) => (
                                    <ToggleGroup
                                        aria-label={__('Notifications')}
                                        // The field stretches its children.
                                        className={cn('flex-wrap', 'max-w-fit')}
                                        id={id}
                                        type="single"
                                        value={field.value}
                                        onValueChange={(v) => {
                                            if (v) field.onChange(v);
                                        }}
                                    >
                                        <ToggleGroupItem
                                            className={cn('flex-none')}
                                            value="daily"
                                        >
                                            {__p('email-mode', 'Once a day')}
                                        </ToggleGroupItem>
                                        <ToggleGroupItem
                                            className={cn('flex-none')}
                                            value="batched"
                                        >
                                            {__p(
                                                'email-mode',
                                                'A few times a day',
                                            )}
                                        </ToggleGroupItem>
                                        <ToggleGroupItem
                                            className={cn('flex-none')}
                                            value="off"
                                        >
                                            {__p('email-mode', 'Never')}
                                        </ToggleGroupItem>
                                    </ToggleGroup>
                                )}
                            </FormField>
                            {/* The mode's own setting only; the other one
                                keeps its value, and is saved too. */}
                            {mode === 'daily' && (
                                <FormInput
                                    className={cn(
                                        '*:data-[slot^=input]:max-w-40',
                                    )}
                                    control={form.control}
                                    description={__(
                                        'In your time zone: %s.',
                                        zone,
                                    )}
                                    label={__('Daily email at')}
                                    name="daily_time"
                                    required
                                    type="time"
                                />
                            )}
                            {mode === 'batched' && (
                                <FormInput
                                    className={cn(
                                        '*:data-[slot^=input]:max-w-40',
                                    )}
                                    control={form.control}
                                    description={__(
                                        'Spread over the day, 1 to 24.',
                                    )}
                                    label={__('Emails a day, at most')}
                                    name="batched_per_day"
                                    required
                                    type="number"
                                />
                            )}
                        </Form>
                    )}
                </PreferencesItem>
                <PreferencesItem>
                    {/* Saved on its own, as it changes. */}
                    <ChatEmailsField />
                </PreferencesItem>
            </fieldset>
        </PreferencesSection>
    );
}
