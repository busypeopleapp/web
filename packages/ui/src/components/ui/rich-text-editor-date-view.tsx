import { useId, useRef, useState } from 'react';

import { dateMentionAttributes } from '@busypeople/lib/documents/dates';
import { isNotFoundError } from '@busypeople/lib/error/service.error';
import { dayOf, isTime } from '@busypeople/lib/time/days';
import { Button } from '@busypeople/ui/components/button';
import { Calendar } from '@busypeople/ui/components/calendar';
import { Input } from '@busypeople/ui/components/input';
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from '@busypeople/ui/components/popover';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import { Switch } from '@busypeople/ui/components/switch';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQuery from '@busypeople/ui/hooks/api/use-query';
import useTimeZone from '@busypeople/ui/hooks/auth/use-time-zone';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useReference, {
    useReferences,
} from '@busypeople/ui/hooks/references/use';
import useRemindersVersion, {
    rereadReminders,
} from '@busypeople/ui/hooks/reminders/use-version';
import useEditorEditable from '@busypeople/ui/hooks/use-editor-editable';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import useWorkspaceState from '@busypeople/ui/hooks/workspace/use-state';
import { collabDocument } from '@busypeople/ui/lib/rich-text-collab';
import { takeDateToOpen } from '@busypeople/ui/lib/rich-text-date-open';
import { cn } from '@busypeople/ui/lib/utils';

import { type NodeViewProps, NodeViewWrapper } from '@tiptap/react';
import { Bell, BellOff, CalendarDays, Trash2 } from 'lucide-react';
import { DateTime } from 'luxon';
import { toast } from 'sonner';

/** A day `YYYY-MM-DD` as a local date, for the calendar. */
function localDate(day: string): Date {
    const [y, m, d] = day.split('-').map(Number);
    return new Date(y, (m ?? 1) - 1, d ?? 1);
}

/**
 * The task a date chip stands for, when it's the first date of a to-do
 * linked to a task: that date is the task's due date.
 */
function linkedTask(props: NodeViewProps): null | string {
    const pos = props.getPos();
    if (typeof pos !== 'number') return null;
    const $pos = props.editor.state.doc.resolve(pos);
    for (let depth = $pos.depth; depth > 0; depth -= 1) {
        const item = $pos.node(depth);
        if (item.type.name !== 'taskItem') continue;
        const task = item.attrs.task as null | string;
        if (!task) return null;
        const start = $pos.start(depth);
        let first: null | number = null;
        item.descendants((child, offset) => {
            if (first === null && child.type.name === 'dateMention') {
                first = start + offset;
            }
            return first === null;
        });
        return first === pos ? task : null;
    }
    return null;
}

/** The ids of the blocks a position is in, innermost first. */
function blockIds(props: NodeViewProps): string[] {
    const pos = props.getPos();
    if (typeof pos !== 'number') return [];
    const $pos = props.editor.state.doc.resolve(pos);
    const ids: string[] = [];
    for (let depth = $pos.depth; depth > 0; depth -= 1) {
        const id = $pos.node(depth).attrs['busypeople.id'] as null | string;
        if (id) ids.push(id);
    }
    return ids;
}

/**
 * The user's own reminder of a date chip, when they have one (upcoming or
 * turned off, of its page for its day and time; its block decides between
 * several): turned off here, and back on. A date reminds whoever asked for
 * it: others are told they have none.
 */
function MyReminder({
    blocks,
    date,
    documentId,
    editing = false,
    time,
}: {
    /**
     * The blocks holding the chip, as the editor has them: the server
     * gives an edited block a new id, so only to choose between several.
     */
    blocks: string[];
    date: string;
    /** Its page, when known. */
    documentId: null | string;
    /**
     * Editing the page: the switch above sets it (recorded once saved),
     * only an existing one is shown.
     */
    editing?: boolean;
    time: null | string;
}) {
    const { __ } = useI18N();
    const { documents: api } = useAPI();
    const { workspace } = useWorkspace();
    // A read-only workspace: the reminder shown, not turned off or on.
    const { readOnly } = useWorkspaceState();
    const workspaceId = workspace?.id ?? '';
    const [changed, setChanged] = useState<null | { disabled: boolean }>(null);
    const blockKey = blocks.join(',');
    // Read again when the server says the user's reminders changed (a
    // page saved with this date, one turned off elsewhere…).
    const version = useRemindersVersion();
    const [seen, setSeen] = useState(version);
    if (seen !== version) {
        setSeen(version);
        setChanged(null);
    }
    // Upcoming and turned off ones: a turned off one is turned back on here.
    const upcoming = useAPIQuery(
        () => api.documentsRemindersGet(workspaceId, 'items=0-99', 'upcoming'),
        [api, version, workspaceId],
        '@busypeople/ui/components/rich-text-editor-date-view:reminders',
    );
    const off = useAPIQuery(
        () => api.documentsRemindersGet(workspaceId, 'items=0-99', 'disabled'),
        [api, version, workspaceId],
        '@busypeople/ui/components/rich-text-editor-date-view:reminders-off',
    );
    const ids = new Set(blockKey.split(','));
    const inBlock = (r: { block: null | string }) =>
        !!r.block && ids.has(r.block);
    const candidates = [
        ...(upcoming.data?.list ?? []),
        ...(off.data?.list ?? []),
    ].filter(
        (r) =>
            r.date === date &&
            (r.time ?? null) === time &&
            (documentId ? r.document === documentId : inBlock(r)),
    );
    const mine =
        candidates.length > 1
            ? (candidates.find(inBlock) ?? candidates[0])
            : candidates[0];
    if (!upcoming.data || !off.data) {
        return upcoming.error || off.error || editing ? null : (
            <Skeleton className={cn('h-8', 'w-full')} />
        );
    }
    if (!mine) {
        return editing ? null : (
            <p
                className={cn('max-w-64', 'text-muted-foreground', 'text-xs')}
                data-slot="rich-text-editor-date-no-reminder"
            >
                {__(
                    'You have no reminder for this date: it reminds the person who switched it on.',
                )}
            </p>
        );
    }
    const disabled = changed?.disabled ?? mine.disabled;

    const toggle = async (next: boolean) => {
        try {
            const res = await api.documentsRemindersReminderIdPatch(
                workspaceId,
                mine.id,
                { disabled: next },
            );
            setChanged({ disabled: res.data.disabled });
            toast.success(
                next
                    ? __('Reminder turned off.')
                    : __('Reminder turned back on.'),
            );
        } catch (err) {
            const gone = isNotFoundError(err);
            toast.error(
                gone
                    ? __('This reminder is no longer available.')
                    : __('The reminder could not be changed.'),
            );
            if (gone) rereadReminders();
        }
    };

    return (
        <div
            className={cn('flex', 'flex-col', 'gap-1.5')}
            data-slot="rich-text-editor-date-reminder"
        >
            {disabled && (
                <p className={cn('text-muted-foreground', 'text-xs')}>
                    {__('Your reminder is turned off.')}
                </p>
            )}
            {/* Read-only: said, not changed (the popover isn't left empty). */}
            {readOnly && !disabled && (
                <p className={cn('text-muted-foreground', 'text-xs')}>
                    {__('You get a reminder on this date.')}
                </p>
            )}
            {!readOnly && (
                <Button
                    className={cn('justify-start')}
                    size="sm"
                    variant="ghost"
                    onClick={() => void toggle(!disabled)}
                >
                    {disabled ? <Bell /> : <BellOff />}
                    {disabled
                        ? __('Turn this reminder back on')
                        : __('Turn off this reminder')}
                </Button>
            )}
        </div>
    );
}

/**
 * A date in the text: a chip with the day (and time), a bell when it
 * reminds. While editing, a click opens its calendar, time and "Remind
 * me"; a new one opens at once. The first date of a to-do linked to a
 * task shows the task's due date, until changed here (the task follows on
 * save).
 */
export function DateMentionView(props: NodeViewProps) {
    const { deleteNode, editor, getPos, node, updateAttributes } = props;
    const { __, __p, locale } = useI18N();
    const editable = useEditorEditable(editor);
    const zone = useTimeZone();
    const timeId = useId();
    const remindId = useId();
    const [open, setOpen] = useState(
        () => editable && takeDateToOpen(editor, getPos()),
    );
    const date = String(node.attrs.date ?? '');
    const time = isTime(node.attrs.time) ? (node.attrs.time as string) : null;
    // Reminders are the members'.
    const { hidden } = useReferences();
    const remind = node.attrs.remind === true && !hidden;
    const blocks = blockIds(props);

    // A linked to-do's date: the task's own, until changed here.
    const task = linkedTask(props);
    const resolved = useReference('task', task ?? '');
    const loaded = useRef(date);
    const due =
        task && date === loaded.current ? dayOf(resolved?.due_date) : null;
    const shown = due ?? date;

    const luxon = locale?.luxonCode ?? 'en-US';
    const day = DateTime.fromISO(shown).setLocale(luxon);
    const label = day.isValid
        ? `${day.toLocaleString(DateTime.DATE_MED)}${time ? ` ${time}` : ''}`
        : shown;
    const zoneNote =
        time && node.attrs.zone ? ` (${String(node.attrs.zone)})` : '';

    const set = (change: {
        date?: string;
        remind?: boolean;
        time?: null | string;
    }) =>
        updateAttributes(
            dateMentionAttributes({
                date: change.date ?? date,
                remind: change.remind ?? remind,
                time: change.time === undefined ? time : change.time,
                // A time is in the user's zone.
                zone,
            }),
        );

    const chip = (
        <span
            className={cn(
                'bg-muted',
                'gap-1',
                'inline-flex',
                'items-center',
                'px-1.5',
                'rounded-md',
                'text-[0.9em]',
                'whitespace-nowrap',

                (editable || remind) && 'cursor-pointer',
                (editable || remind) && 'hover:bg-accent',
            )}
            data-remind={remind || undefined}
            data-slot="rich-text-editor-date"
            data-task-due={due ? true : undefined}
            title={`${label}${zoneNote}${remind ? ` · ${__('Date with a reminder')}` : ''}`}
        >
            <CalendarDays
                aria-hidden
                className={cn('size-3.5', 'text-muted-foreground')}
            />
            {label}
            {remind && (
                <Bell
                    aria-label={__('Date with a reminder')}
                    className={cn('size-3', 'text-primary')}
                    role="img"
                />
            )}
        </span>
    );

    return (
        <NodeViewWrapper as="span" contentEditable={false}>
            {editable || remind ? (
                <Popover open={open} onOpenChange={setOpen}>
                    <PopoverTrigger asChild>
                        <button
                            aria-label={__('Date: %s', label)}
                            className={cn('align-baseline')}
                            type="button"
                        >
                            {chip}
                        </button>
                    </PopoverTrigger>
                    <PopoverContent
                        align="start"
                        className={cn('p-0', 'w-auto')}
                    >
                        {/* Reading: only the user's reminder of it. */}
                        {!editable && (
                            <div className={cn('min-w-56', 'p-3')}>
                                <MyReminder
                                    blocks={blocks}
                                    date={date}
                                    documentId={collabDocument(editor)}
                                    time={time}
                                />
                            </div>
                        )}
                        {editable && (
                            <>
                                <Calendar
                                    defaultMonth={localDate(shown)}
                                    mode="single"
                                    selected={localDate(shown)}
                                    onSelect={(picked) => {
                                        const next = picked
                                            ? DateTime.fromJSDate(
                                                  picked,
                                              ).toISODate()
                                            : null;
                                        if (next) set({ date: next });
                                    }}
                                />
                                <div
                                    className={cn(
                                        'border-t',
                                        'flex',
                                        'flex-col',
                                        'gap-3',
                                        'p-3',
                                    )}
                                >
                                    <div
                                        className={cn(
                                            'flex',
                                            'gap-2',
                                            'items-center',
                                        )}
                                    >
                                        <label
                                            className={cn('flex-1', 'text-sm')}
                                            htmlFor={timeId}
                                        >
                                            {__p('date-mention', 'Time')}
                                        </label>
                                        {/* Saved when left (or on Enter): saved on
                                    each key, the field drew again and lost
                                    the minutes being typed. */}
                                        <Input
                                            className={cn('h-8', 'w-28')}
                                            defaultValue={time ?? ''}
                                            id={timeId}
                                            key={time ?? ''}
                                            type="time"
                                            onBlur={(e) => {
                                                const next =
                                                    e.target.value || null;
                                                if (next !== time)
                                                    set({ time: next });
                                            }}
                                            onKeyDown={(e) => {
                                                if (e.key === 'Enter') {
                                                    e.preventDefault();
                                                    e.currentTarget.blur();
                                                }
                                            }}
                                        />
                                    </div>
                                    <div
                                        className={cn(
                                            'flex',
                                            'gap-2',
                                            'items-center',
                                        )}
                                    >
                                        <label
                                            className={cn('flex-1', 'text-sm')}
                                            htmlFor={remindId}
                                        >
                                            {__('Remind me')}
                                        </label>
                                        <Switch
                                            checked={remind}
                                            id={remindId}
                                            onCheckedChange={(on) =>
                                                set({ remind: on })
                                            }
                                        />
                                    </div>
                                    {remind && (
                                        <p
                                            className={cn(
                                                'text-muted-foreground',
                                                'text-xs',
                                            )}
                                        >
                                            {time
                                                ? __(
                                                      'You’re notified at %s, in your time zone.',
                                                      time,
                                                  )
                                                : __(
                                                      'You’re notified at 9:00, in your time zone.',
                                                  )}
                                        </p>
                                    )}
                                    <Button
                                        className={cn('justify-start')}
                                        size="sm"
                                        variant="ghost"
                                        onClick={() => {
                                            setOpen(false);
                                            deleteNode();
                                        }}
                                    >
                                        <Trash2 />
                                        {__('Remove the date')}
                                    </Button>
                                    {remind && (
                                        <MyReminder
                                            blocks={blocks}
                                            date={date}
                                            documentId={collabDocument(editor)}
                                            editing
                                            time={time}
                                        />
                                    )}
                                </div>
                            </>
                        )}
                    </PopoverContent>
                </Popover>
            ) : (
                chip
            )}
        </NodeViewWrapper>
    );
}
