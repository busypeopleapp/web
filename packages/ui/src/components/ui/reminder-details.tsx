import * as React from 'react';

import { reminderHash } from '@busypeople/lib/documents/blocks';
import {
    reminderPermissions,
    reminderState,
} from '@busypeople/lib/reminders/rules';
import type { DocumentsReminderOutput as Reminder } from '@busypeople/server/client/api';
import { Button } from '@busypeople/ui/components/button';
import { ChatExcerpt } from '@busypeople/ui/components/chat-excerpt';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '@busypeople/ui/components/dialog';
import { PlainText } from '@busypeople/ui/components/plain-text';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import useAuth from '@busypeople/ui/hooks/auth/use';
import useTimeZone from '@busypeople/ui/hooks/auth/use-time-zone';
import useChats from '@busypeople/ui/hooks/chats/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { useResolvedMemberName } from '@busypeople/ui/hooks/members/use-member';
import useReference, {
    useReferences,
} from '@busypeople/ui/hooks/references/use';
import {
    documentTarget,
    useDocumentLabel,
    useDocumentPlace,
} from '@busypeople/ui/hooks/references/use-document-place';
import useReminderMessage from '@busypeople/ui/hooks/reminders/use-message';
import useWorkspaceState from '@busypeople/ui/hooks/workspace/use-state';
import { cn } from '@busypeople/ui/lib/utils';

import { Bell, BellOff, CircleCheck, Pencil } from 'lucide-react';
import { DateTime } from 'luxon';

interface IReminderDetailsProps {
    /** It can't be shown: no longer there, or the request failed. */
    error?: 'failed' | 'gone' | null;
    /** Closed: the focus goes back to where it was, unless prevented. */
    onCloseAutoFocus?: (event: Event) => void;
    /** Turns it off. */
    onDisable: (reminder: Reminder) => void;
    /** Marks it done. */
    onDone: (reminder: Reminder) => void;
    onEdit: (reminder: Reminder) => void;
    /** Asks for its notification again. */
    onEnable: (reminder: Reminder) => void;
    onOpenChange: (open: boolean) => void;
    open: boolean;
    /** The reminder; null while it's read. */
    reminder: null | Reminder;
}

/** A member's name, as text: fits in a link. */
function MemberName({ id }: { id: null | string }) {
    const { __ } = useI18N();
    const nameOf = useResolvedMemberName();
    const member = useReference('member', id ?? '');
    if (!id || member?.deleted) return __('Former member');
    return member ? nameOf(member) : '…';
}

/** A line of the details: what it is, then its value. */
function Line({
    children,
    label,
}: {
    children: React.ReactNode;
    label: string;
}) {
    return (
        <div className={cn('flex', 'flex-col', 'gap-0.5', 'min-w-0')}>
            <dt className={cn('text-muted-foreground', 'text-xs')}>{label}</dt>
            <dd className={cn('min-w-0', 'text-sm', 'wrap-anywhere')}>
                {children}
            </dd>
        </div>
    );
}

/** A link of the app to what the reminder is linked to; its text without one. */
function Target({
    children,
    className,
    href,
}: {
    children: React.ReactNode;
    className?: string;
    href: null | string;
}) {
    const { linkComponent: Link } = useReferences();
    return href && Link ? (
        <Link
            className={cn(
                'focus-visible:outline-none',
                'focus-visible:ring-2',
                'focus-visible:ring-ring',
                'rounded-xs',

                className ?? [
                    'font-medium',
                    'hover:no-underline',
                    'text-primary',
                    'underline',
                    'underline-offset-4',
                ],
            )}
            href={href}
        >
            {children}
        </Link>
    ) : (
        <span>{children}</span>
    );
}

/** The name of what it is linked to, or what it is when it has none. */
function DocumentName({ id, name }: { id: string; name: null | string }) {
    const label = useDocumentLabel();
    const place = useDocumentPlace(name ? '' : id);
    return name || label(place);
}

/**
 * Its page, opened at its date; a description, in its task or milestone; or
 * a comment, in the thread of its page or task.
 */
function LinkedDocument({ id, reminder }: { id: string; reminder: Reminder }) {
    const { __, __p } = useI18N();
    const { href } = useReferences();
    const label = useDocumentLabel();
    const place = useDocumentPlace(id);
    // Not known (yet): still a link, which finds out where it's shown.
    const target = documentTarget(
        href,
        id,
        place.document ?? { profile: 'unknown' },
        reminderHash(reminder),
    );
    return (
        <Line
            label={
                reminder.document_name || place.kind === 'page'
                    ? __('Page')
                    : __p('reminder', 'Linked to')
            }
        >
            <Target href={target}>
                {reminder.document_name || label(place)}
            </Target>
        </Line>
    );
}

/** Its chat, and the message it's about when it can still be read. */
function LinkedChat({ id, reminder }: { id: string; reminder: Reminder }) {
    const { __, __n } = useI18N();
    const { href } = useReferences();
    const { chats } = useChats();
    const message = useReminderMessage(id, reminder.message);
    const chat = chats.get(id);
    const link = (messageId: string, root?: null | string) =>
        href('message', messageId, {
            chat: { id, kind: '', visibility: '' },
            thread_root: root,
        });
    return (
        <>
            <Line label={__('Chat')}>
                <Target href={link('')}>
                    {reminder.chat_name ? (
                        reminder.chat_name
                    ) : chat?.kind === 'direct' ? (
                        <MemberName id={chat.peer ?? null} />
                    ) : chat?.kind === 'group' ? (
                        chat.name ||
                        __n(
                            'Group of %d person',
                            'Group of %d people',
                            chat.members_count,
                            chat.members_count,
                        )
                    ) : (
                        __('A direct chat')
                    )}
                </Target>
            </Line>
            {reminder.message && message.state === 'loading' && (
                <Skeleton className={cn('h-14', 'w-full')} />
            )}
            {reminder.message && message.state === 'ready' && (
                <Line label={__('Message')}>
                    <Target
                        className={cn(
                            'block',
                            'border-l-4',
                            'hover:bg-accent',
                            'px-3',
                            'py-1.5',
                        )}
                        href={link(reminder.message, message.threadRoot)}
                    >
                        <span
                            className={cn('block', 'font-medium', 'text-xs')}
                            data-slot="reminder-message-author"
                        >
                            <MemberName id={message.author} />
                        </span>
                        <span
                            className={cn(
                                'line-clamp-3',
                                'whitespace-pre-wrap',
                            )}
                            data-slot="reminder-message"
                        >
                            {message.body ? (
                                <ChatExcerpt body={message.body} />
                            ) : (
                                __('A message')
                            )}
                        </span>
                    </Target>
                </Line>
            )}
        </>
    );
}

/** What the dialog shows of a reminder, and what can be done with it. */
function Details({
    onDisable,
    onDone,
    onEdit,
    onEnable,
    reminder,
}: Pick<
    IReminderDetailsProps,
    'onDisable' | 'onDone' | 'onEdit' | 'onEnable'
> & {
    reminder: Reminder;
}) {
    const { __, __p, locale } = useI18N();
    const { user } = useAuth();
    const { readOnly } = useWorkspaceState();
    const zone = useTimeZone();
    const luxon = locale?.luxonCode ?? 'en-US';
    const me = user?.id;
    const can = reminderPermissions(reminder, me, readOnly);
    const at = (iso: null | string) =>
        iso
            ? DateTime.fromISO(iso)
                  .setZone(zone)
                  .setLocale(luxon)
                  .toLocaleString(DateTime.DATETIME_FULL)
            : '';
    // Set in another time zone: its day and time there too.
    const elsewhere =
        reminder.zone && reminder.zone !== zone
            ? DateTime.fromISO(reminder.due_at)
                  .setZone(reminder.zone)
                  .setLocale(luxon)
            : null;
    const states = {
        done: () => __('Done %s', at(reminder.done_at)),
        off: () => __p('reminder', 'No notification'),
        sent: () => __('Sent %s', at(reminder.sent_at)),
        waiting: () => __p('reminder', 'Not sent yet'),
    };
    return (
        <>
            <DialogHeader>
                <DialogTitle
                    className={cn('leading-snug', 'text-left', 'wrap-anywhere')}
                >
                    {reminder.note ||
                        (reminder.chat
                            ? reminder.message
                                ? __('About a message')
                                : __('Reminder')
                            : reminder.document && (
                                  <DocumentName
                                      id={reminder.document}
                                      name={reminder.document_name}
                                  />
                              ))}
                </DialogTitle>
                <DialogDescription className={cn('text-left')}>
                    {at(reminder.due_at)}
                </DialogDescription>
            </DialogHeader>
            {reminder.description && (
                <PlainText
                    className={cn('text-sm')}
                    text={reminder.description}
                />
            )}
            <dl
                className={cn('flex', 'flex-col', 'gap-3')}
                data-slot="reminder-lines"
            >
                {elsewhere?.isValid && (
                    <Line label={__('Time zone')}>
                        {`${reminder.zone} (${elsewhere.toLocaleString(DateTime.DATETIME_MED)})`}
                    </Line>
                )}
                {reminder.user !== me && (
                    <Line label={__p('reminder', 'For')}>
                        <MemberName id={reminder.user} />
                    </Line>
                )}
                {reminder.created_by && reminder.created_by !== me && (
                    <Line label={__p('reminder', 'Set by')}>
                        <MemberName id={reminder.created_by} />
                    </Line>
                )}
                <Line label={__p('reminder', 'State')}>
                    {states[reminderState(reminder)]()}
                </Line>
                {reminder.document && (
                    <LinkedDocument
                        id={reminder.document}
                        reminder={reminder}
                    />
                )}
                {reminder.chat && (
                    <LinkedChat id={reminder.chat} reminder={reminder} />
                )}
            </dl>
            {(can.edit || can.done || can.disable || can.enable) && (
                <div
                    // Within reach under a long description.
                    className={cn(
                        '-bottom-6',
                        '-mb-6',
                        '-mx-6',
                        'bg-background',
                        'border-t',
                        'flex',
                        'flex-col-reverse',
                        'gap-2',
                        'px-6',
                        'py-4',
                        'sm:flex-row',
                        'sm:justify-end',
                        'sticky',
                    )}
                    data-slot="reminder-actions"
                >
                    {/* One button: it keeps the focus when it turns. */}
                    {(can.disable || can.enable) && (
                        <Button
                            size="sm"
                            variant="ghost"
                            onClick={() =>
                                (can.enable ? onEnable : onDisable)(reminder)
                            }
                        >
                            {can.enable ? <Bell /> : <BellOff />}
                            {can.enable
                                ? __('Remind me')
                                : __('Don’t remind me')}
                        </Button>
                    )}
                    {can.edit && (
                        <Button
                            size="sm"
                            variant="outline"
                            onClick={() => onEdit(reminder)}
                        >
                            <Pencil />
                            {__('Edit')}
                        </Button>
                    )}
                    {can.done && (
                        <Button size="sm" onClick={() => onDone(reminder)}>
                            <CircleCheck />
                            {__('Mark as done')}
                        </Button>
                    )}
                </div>
            )}
        </>
    );
}

/**
 * One reminder, whole: its title and description, when it comes (and in
 * its time zone when it isn't the reader's), who set it or whom it's for,
 * where it stands, and what it is linked to, a page, a chat or a message.
 * With what its reader may do: mark it done, edit it, turn it off.
 */
function ReminderDetails({
    error = null,
    onCloseAutoFocus,
    onDisable,
    onDone,
    onEdit,
    onEnable,
    onOpenChange,
    open,
    reminder,
}: IReminderDetailsProps) {
    const { __ } = useI18N();
    const content = React.useRef<HTMLDivElement>(null);
    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent
                // Focused only to be read from its start: no ring.
                className={cn('outline-none')}
                data-slot="reminder-details"
                ref={content}
                onCloseAutoFocus={onCloseAutoFocus}
                onOpenAutoFocus={(event) => {
                    // The dialog itself: read from its title, not scrolled
                    // to a link of its description.
                    event.preventDefault();
                    content.current?.focus();
                }}
            >
                {reminder ? (
                    <Details
                        key={reminder.id}
                        reminder={reminder}
                        onDisable={onDisable}
                        onDone={onDone}
                        onEdit={onEdit}
                        onEnable={onEnable}
                    />
                ) : (
                    <>
                        <DialogHeader>
                            <DialogTitle>{__('Reminder')}</DialogTitle>
                            <DialogDescription>
                                {error === 'gone'
                                    ? __(
                                          'This reminder no longer exists, or you can no longer see what it is about.',
                                      )
                                    : error
                                      ? __('The reminder could not be loaded.')
                                      : __('Loading…')}
                            </DialogDescription>
                        </DialogHeader>
                        {!error && (
                            <Skeleton className={cn('h-24', 'w-full')} />
                        )}
                    </>
                )}
            </DialogContent>
        </Dialog>
    );
}

export { DocumentName, type IReminderDetailsProps, ReminderDetails };
