import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';

import {
    customReminderSchema,
    type CustomReminderValues,
    reminderIn,
} from '@busypeople/app/pages/workspace/chats/reminders-schema';
import {
    type IChatReminder,
    useReminderWhen,
} from '@busypeople/app/pages/workspace/chats/use-create-reminder';
import type { IRemindMe, RemindMeError } from '@busypeople/lib/chats/remindme';
import type { IRemindCommand } from '@busypeople/lib/chats/remindme-command';
import { splitReminderText } from '@busypeople/lib/reminders/text';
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
    FormInput,
    FormRootError,
    FormSubmit,
} from '@busypeople/ui/components/form';
import useAPI from '@busypeople/ui/hooks/api/use';
import useTimeZone from '@busypeople/ui/hooks/auth/use-time-zone';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import {
    useMember,
    useMemberDisplayName,
} from '@busypeople/ui/hooks/members/use-member';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

import { zodResolver } from '@hookform/resolvers/zod';
import { BellRing, Lock } from 'lucide-react';
import { DateTime } from 'luxon';

/** A member's name, given to `children` once known. */
function WithMemberName({
    children,
    id,
}: {
    children: (name: null | string) => React.ReactNode;
    id: string;
}) {
    const { workspaces: api } = useAPI();
    const { workspace } = useWorkspace();
    const { member } = useMember(api, workspace?.id ?? '', id);
    const name = useMemberDisplayName();
    return children(member ? name(member) : null);
}

/**
 * What a reminder command was read as, over the message box: "I'll remind
 * you Tuesday 14:00: Call Bob" (or "I'll remind Paul…"), to set, edit
 * (back in the box) or cancel; why not when it can't be (no date, a time
 * past, a group or nobody named). In a private chat, no text goes with
 * it, said so.
 */
export function RemindMeConfirm({
    command,
    ...props
}: {
    command: IRemindCommand;
    onCancel: () => void;
    /** Sets it; resolves with whether it was. */
    onCreate: (reminder: IChatReminder) => Promise<boolean>;
    /** Puts the command back in the message box. */
    onEdit: () => void;
    privateChat: boolean;
}) {
    const { target } = command;
    return target.kind === 'member' ? (
        <WithMemberName id={target.id}>
            {(name) =>
                name !== null && (
                    <Confirm
                        {...props}
                        body={command.body}
                        forMember={{ id: target.id, name }}
                    />
                )
            }
        </WithMemberName>
    ) : (
        <Confirm
            {...props}
            body={command.body}
            refused={
                target.kind === 'group'
                    ? 'group'
                    : target.kind === 'nobody'
                      ? 'nobody'
                      : null
            }
        />
    );
}

/** The confirmation of a reminder command read, for the user or a member. */
function Confirm({
    body,
    forMember,
    onCancel,
    onCreate,
    onEdit,
    privateChat,
    refused = null,
}: {
    body: string;
    forMember?: { id: string; name: string };
    onCancel: () => void;
    onCreate: (reminder: IChatReminder) => Promise<boolean>;
    onEdit: () => void;
    privateChat: boolean;
    /** Why no one can be reminded: a group, or nobody named. */
    refused?: 'group' | 'nobody' | null;
}) {
    const { __ } = useI18N();
    const zone = useTimeZone();
    const when = useReminderWhen();
    const [read, setRead] = useState<
        null | { error: RemindMeError } | { reminder: IRemindMe }
    >(null);
    const [saving, setSaving] = useState(false);
    // Read: the focus on its main button (set, or edit when it can't be
    // set), so Enter does it and Escape cancels, with no click.
    const box = useRef<HTMLDivElement>(null);
    useEffect(() => {
        if (!read) return;
        box.current
            ?.querySelector<HTMLButtonElement>('[data-default-action]')
            ?.focus();
    }, [read]);

    useEffect(() => {
        let cancelled = false;
        // The parser (and its date library) only when the command is used.
        void import('@busypeople/lib/chats/remindme').then(
            ({ parseReminder }) => {
                if (!cancelled) setRead(parseReminder(body, new Date(), zone));
            },
        );
        return () => {
            cancelled = true;
        };
    }, [body, zone]);

    if (!read) return null;
    const reminder = refused || !('reminder' in read) ? null : read.reminder;
    const text = privateChat ? '' : (reminder?.note ?? '');
    // As its title will read: a long text is cut, and kept whole with it.
    const { note } = splitReminderText(text);

    const create = async () => {
        if (!reminder) return;
        setSaving(true);
        const done = await onCreate({
            date: reminder.date,
            for: forMember,
            note: text,
            relative: reminder.relative,
            time: reminder.time,
        });
        setSaving(false);
        if (done) onCancel();
    };

    const at = reminder ? when(reminder.date, reminder.time) : '';
    const said = refused
        ? refused === 'group'
            ? __(
                  'A reminder is for one person, not a group: name them, as in “/remind @Paul call the client tomorrow”.',
              )
            : __(
                  'Name who to remind, as in “/remind @Paul call the client tomorrow”, or use /remindme.',
              )
        : reminder
          ? forMember
              ? note
                  ? __('I’ll remind %s %s: %s', forMember.name, at, note)
                  : __('I’ll remind %s %s.', forMember.name, at)
              : note
                ? __('I’ll remind you %s: %s', at, note)
                : __('I’ll remind you %s.', at)
          : 'error' in read && read.error === 'past'
            ? __('This time is already past.')
            : __(
                  'I couldn’t find when. Try “/remindme call Bob tomorrow at 9:00”.',
              );

    return (
        <div
            className={cn(
                'bg-muted/50',
                'border',
                'flex',
                'flex-col',
                'gap-2',
                'mb-2',
                'mx-3',
                'px-3',
                'py-2',
                'rounded-lg',
                'text-sm',
            )}
            data-slot="chat-remindme"
            ref={box}
            role="status"
            onKeyDown={(e) => {
                if (e.key === 'Escape') {
                    e.preventDefault();
                    onCancel();
                }
            }}
        >
            <p className={cn('flex', 'gap-2', 'items-start')}>
                <BellRing
                    aria-hidden
                    className={cn(
                        'mt-0.5',
                        'shrink-0',
                        'size-4',
                        'text-primary',
                    )}
                />
                <span>{said}</span>
            </p>
            {reminder && privateChat && reminder.note && (
                <p
                    className={cn(
                        'flex',
                        'gap-2',
                        'items-center',
                        'text-muted-foreground',
                        'text-xs',
                    )}
                >
                    <Lock aria-hidden className={cn('size-3.5')} />
                    {__('Reminders in private chats don’t include text.')}
                </p>
            )}
            <div className={cn('flex', 'gap-2', 'justify-end')}>
                <Button size="sm" variant="ghost" onClick={onCancel}>
                    {__('Cancel')}
                </Button>
                <Button
                    data-default-action={reminder ? undefined : true}
                    size="sm"
                    variant="outline"
                    onClick={onEdit}
                >
                    {__('Edit')}
                </Button>
                {reminder && (
                    <Button
                        data-default-action
                        disabled={saving}
                        size="sm"
                        onClick={() => void create()}
                    >
                        {__('Set the reminder')}
                    </Button>
                )}
            </div>
        </div>
    );
}

/** The quick choices of a message's reminder. */
const QUICK = [
    { label: 'in-20-minutes', minutes: 20 },
    { label: 'in-1-hour', minutes: 60 },
    { label: 'in-3-hours', minutes: 180 },
    { label: 'tomorrow', minutes: null },
] as const;

/**
 * "Remind me about this": when to be reminded of a message, in 20 minutes,
 * 1 or 3 hours, tomorrow at 9:00, or a day and time picked.
 */
export function RemindAboutDialog({
    onOpenChange,
    onPick,
}: {
    onOpenChange: (open: boolean) => void;
    /** Sets it; resolves with whether it was. */
    onPick: (when: { date: string; time: null | string }) => Promise<boolean>;
}) {
    const { __, __p } = useI18N();
    const zone = useTimeZone();
    const [custom, setCustom] = useState(false);
    const form = useForm<CustomReminderValues>({
        defaultValues: {
            date: DateTime.now().setZone(zone).plus({ days: 1 }),
            time: '09:00',
        },
        resolver: zodResolver(customReminderSchema),
    });
    const labels: Record<(typeof QUICK)[number]['label'], string> = {
        'in-1-hour': __('In 1 hour'),
        'in-3-hours': __('In 3 hours'),
        'in-20-minutes': __('In 20 minutes'),
        tomorrow: __('Tomorrow at 9:00'),
    };

    const pick = async (when: { date: string; time: null | string }) => {
        if (await onPick(when)) onOpenChange(false);
    };

    return (
        <Dialog open onOpenChange={onOpenChange}>
            <DialogContent className={cn('sm:max-w-sm')}>
                <DialogHeader>
                    <DialogTitle>{__('Remind me about this')}</DialogTitle>
                    <DialogDescription>
                        {__('You get a notification at that time.')}
                    </DialogDescription>
                </DialogHeader>
                <div className={cn('flex', 'flex-col', 'gap-1')}>
                    {QUICK.map((q) => (
                        <Button
                            className={cn('justify-start')}
                            key={q.label}
                            variant="ghost"
                            onClick={() =>
                                void pick(
                                    reminderIn(
                                        DateTime.now().setZone(zone),
                                        q.minutes,
                                    ),
                                )
                            }
                        >
                            {labels[q.label]}
                        </Button>
                    ))}
                    <Button
                        aria-expanded={custom}
                        className={cn('justify-start')}
                        variant="ghost"
                        onClick={() => setCustom((c) => !c)}
                    >
                        {__('Pick a day and time…')}
                    </Button>
                </div>
                {custom && (
                    <Form
                        className={cn(
                            'border-t',
                            'flex',
                            'flex-col',
                            'gap-3',
                            'pt-3',
                        )}
                        form={form}
                        onSubmit={async (values) => {
                            const at = DateTime.fromISO(
                                `${values.date.toISODate()}T${values.time}`,
                                { zone },
                            );
                            if (at <= DateTime.now()) {
                                form.setError('root', {
                                    message: __('This time is already past.'),
                                });
                                return;
                            }
                            await pick({
                                date: values.date.toISODate() ?? '',
                                time: values.time,
                            });
                        }}
                    >
                        <FormRootError />
                        <FormDatePicker
                            control={form.control}
                            label={__p('chat-reminder', 'Day')}
                            name="date"
                            required
                        />
                        <FormInput
                            control={form.control}
                            label={__p('chat-reminder', 'Time')}
                            name="time"
                            required
                            type="time"
                        />
                        <FormSubmit>{__('Set the reminder')}</FormSubmit>
                    </Form>
                )}
            </DialogContent>
        </Dialog>
    );
}
