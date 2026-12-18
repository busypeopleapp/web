import * as React from 'react';
import { useForm } from 'react-hook-form';

import {
    calendarSchema,
    type ICalendarFormValues,
    toCalendarInput,
} from '@busypeople/app/pages/workspace/calendar/schema';
import { useCalendarNames } from '@busypeople/app/pages/workspace/calendar/use-calendar-names';
import { describeError } from '@busypeople/lib/error/describe';
import { setServiceErrors } from '@busypeople/lib/form/set-service-errors';
import type { CalendarsCalendarOutput as Calendar } from '@busypeople/server/client/api';
import { Button } from '@busypeople/ui/components/button';
import {
    Dialog,
    DialogContent,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@busypeople/ui/components/dialog';
import {
    Form,
    FormColorPicker,
    FormInput,
    FormTextarea,
    FormRootError,
    FormSelect,
    FormSubmit,
    FormSwitch,
} from '@busypeople/ui/components/form';
import useAPI from '@busypeople/ui/hooks/api/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

import { zodResolver } from '@hookform/resolvers/zod';

/** A new calendar (shared: a workspace one), or one to change. */
export type CalendarTarget =
    { calendar: Calendar; kind: 'edit' } | { kind: 'new'; shared: boolean };

/** The form's values for a calendar, or a new one's defaults. */
function valuesOf(target: CalendarTarget | null): ICalendarFormValues {
    if (target?.kind === 'edit') {
        const c = target.calendar;
        return {
            color: c.color ?? '',
            description: c.description ?? '',
            membersCanEdit: c.members_can_edit,
            name: c.name ?? '',
            noOverlap: c.no_overlap,
            visibility: c.visibility,
        };
    }
    // New personal calendars start private, shared ones public.
    return {
        color: '',
        description: '',
        membersCanEdit: false,
        name: '',
        noOverlap: false,
        visibility: target?.shared ? 'public' : 'private',
    };
}

/**
 * Creates a calendar (a workspace one for admins: a meeting room…) or
 * changes one: its name, colour, who sees its events, and a shared one's
 * options (anyone edits, no overlaps).
 */
export function CalendarDialog({
    onOpenChange,
    onSaved,
    target,
}: {
    onOpenChange: (open: boolean) => void;
    onSaved: () => void;
    target: CalendarTarget | null;
}) {
    const { __ } = useI18N();
    const { calendars: api } = useAPI();
    const { workspace } = useWorkspace();
    const { getLogger } = useLogger();
    // A default calendar may be left unnamed: it shows its owner's name.
    const edited = target?.kind === 'edit' ? target.calendar : null;
    const unnamed = !!edited?.default;
    const { ownerName } = useCalendarNames(edited ? [edited] : []);
    const schema = React.useMemo(() => calendarSchema(unnamed), [unnamed]);
    const form = useForm<ICalendarFormValues>({
        defaultValues: valuesOf(target),
        resolver: zodResolver(schema),
    });
    React.useEffect(() => {
        if (target) form.reset(valuesOf(target));
    }, [form, target]);
    const shared =
        target?.kind === 'new'
            ? target.shared
            : target?.calendar.kind === 'shared';

    const onSubmit = async (values: ICalendarFormValues) => {
        if (!workspace || !target) return;
        try {
            if (target.kind === 'new') {
                await api.calendarsPost(
                    workspace.id,
                    toCalendarInput(values, shared),
                );
            } else {
                // The same fields but `shared`, which a calendar keeps; an
                // empty name clears a default calendar's.
                const input = toCalendarInput(values, shared);
                await api.calendarsIdPatch(workspace.id, target.calendar.id, {
                    color: input.color,
                    description: input.description,
                    members_can_edit: input.members_can_edit,
                    name: input.name,
                    no_overlap: input.no_overlap,
                    visibility: input.visibility,
                });
            }
            onSaved();
            onOpenChange(false);
        } catch (err) {
            getLogger(
                '@busypeople/app/pages/workspace/calendar:calendar',
            ).debug('a calendar change failed', describeError(err));
            if (!setServiceErrors(form, err)) {
                form.setError('root', {
                    message: __('The calendar could not be saved.'),
                });
            }
        }
    };

    return (
        <Dialog open={!!target} onOpenChange={onOpenChange}>
            <DialogContent className={cn('sm:max-w-md')}>
                <DialogHeader>
                    <DialogTitle>
                        {target?.kind === 'edit'
                            ? __('Calendar settings')
                            : shared
                              ? __('New shared calendar')
                              : __('New calendar')}
                    </DialogTitle>
                </DialogHeader>
                <Form
                    className={cn('flex', 'flex-col', 'gap-4')}
                    form={form}
                    onSubmit={onSubmit}
                >
                    <FormRootError />
                    <FormInput
                        control={form.control}
                        label={__('Name')}
                        name="name"
                        placeholder={
                            edited && unnamed ? ownerName(edited) : undefined
                        }
                        required={!unnamed}
                    />
                    <FormTextarea
                        control={form.control}
                        label={__('Description')}
                        name="description"
                        placeholder={__(
                            'What it is for, where it is, how many it holds…',
                        )}
                    />
                    <FormColorPicker
                        control={form.control}
                        label={__('Colour')}
                        name="color"
                        placeholder={__('None')}
                    />
                    <FormSelect
                        control={form.control}
                        label={__('Who sees its events')}
                        name="visibility"
                        options={[
                            {
                                label: __('Everyone in the workspace'),
                                value: 'public',
                            },
                            {
                                label: __('Only its time, as busy'),
                                value: 'private',
                            },
                        ]}
                    />
                    {shared && (
                        <>
                            <FormSwitch
                                control={form.control}
                                description={__(
                                    'Every member can add, change and delete its events.',
                                )}
                                label={__('Members can edit')}
                                name="membersCanEdit"
                            />
                            <FormSwitch
                                control={form.control}
                                description={__(
                                    'Busy events cannot overlap, as for a meeting room.',
                                )}
                                label={__('No double booking')}
                                name="noOverlap"
                            />
                        </>
                    )}
                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => onOpenChange(false)}
                        >
                            {__('Cancel')}
                        </Button>
                        <FormSubmit>{__('Save')}</FormSubmit>
                    </DialogFooter>
                </Form>
            </DialogContent>
        </Dialog>
    );
}
