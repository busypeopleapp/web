import * as React from 'react';

import { describeError } from '@busypeople/lib/error/describe';
import { getServiceError } from '@busypeople/lib/error/service.error';
import type { CalendarsCalendarOutput as Calendar } from '@busypeople/server/client/api';
import { Alert, AlertDescription } from '@busypeople/ui/components/alert';
import { Button } from '@busypeople/ui/components/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '@busypeople/ui/components/dialog';
import { Label } from '@busypeople/ui/components/label';
import type { PickedMember as Member } from '@busypeople/ui/components/workspace-user-picker';
import { WorkspaceUserPicker } from '@busypeople/ui/components/workspace-user-picker';
import useAPI from '@busypeople/ui/hooks/api/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import { useMemberDisplayName } from '@busypeople/ui/hooks/members/use-member';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

import { CalendarDays, Lock } from 'lucide-react';

/**
 * Adds a member's calendar to the user's list: the member, then one of
 * their calendars (a private one shows only busy times).
 */
export function MemberCalendarDialog({
    listed,
    onOpenChange,
    onSaved,
    open,
}: {
    /** The calendars already in the user's list. */
    listed: ReadonlySet<string>;
    onOpenChange: (open: boolean) => void;
    onSaved: () => void;
    open: boolean;
}) {
    const { __ } = useI18N();
    const nameOf = useMemberDisplayName();
    const { calendars: api } = useAPI();
    const { workspace } = useWorkspace();
    const { getLogger } = useLogger();
    const [member, setMember] = React.useState<Member | null>(null);
    const [list, setList] = React.useState<Calendar[] | null>(null);
    const [error, setError] = React.useState<null | string>(null);
    React.useEffect(() => {
        if (!open) {
            setMember(null);
            setList(null);
            setError(null);
        }
    }, [open]);

    const pick = (m: Member) => {
        if (!workspace) return;
        setMember(m);
        setList(null);
        setError(null);
        api.calendarsMembersUserGet(workspace.id, m.user_id)
            .then((res) => setList(res.data.list))
            .catch((err: unknown) => {
                getLogger(
                    '@busypeople/app/pages/workspace/calendar:member',
                ).debug(
                    'could not read a member’s calendars',
                    describeError(err),
                );
                setError(__('Their calendars could not be read.'));
            });
    };

    const add = async (calendar: Calendar) => {
        if (!workspace) return;
        try {
            await api.calendarsIdPrefsPut(workspace.id, calendar.id, {
                hidden: false,
            });
            onSaved();
            onOpenChange(false);
        } catch (err) {
            setError(
                getServiceError(err)?.message ??
                    __('The calendar could not be added.'),
            );
        }
    };

    const name = member ? nameOf(member) : '';

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className={cn('sm:max-w-md')}>
                <DialogHeader>
                    <DialogTitle>{__('Add a member’s calendar')}</DialogTitle>
                    <DialogDescription>
                        {__(
                            'See a member’s events next to yours. On a private calendar, only busy times show.',
                        )}
                    </DialogDescription>
                </DialogHeader>
                <div className={cn('flex', 'flex-col', 'gap-1.5')}>
                    <Label htmlFor="member-calendar-picker">
                        {__('Whose calendar')}
                    </Label>
                    <WorkspaceUserPicker
                        id="member-calendar-picker"
                        kind="person"
                        onPicked={pick}
                    />
                </div>
                {error && (
                    <Alert variant="destructive">
                        <AlertDescription>{error}</AlertDescription>
                    </Alert>
                )}
                {member && list && (
                    <div className={cn('flex', 'flex-col', 'gap-1')}>
                        <p className={cn('font-medium', 'text-sm')}>{name}</p>
                        {list.length === 0 && (
                            <p
                                className={cn(
                                    'text-muted-foreground',
                                    'text-sm',
                                )}
                            >
                                {__('No calendar to add.')}
                            </p>
                        )}
                        {list.map((c) => (
                            <div
                                className={cn(
                                    'flex',
                                    'gap-2',
                                    'items-center',
                                    'py-1',
                                )}
                                key={c.id}
                            >
                                {c.access === 'busy' ? (
                                    <Lock
                                        className={cn(
                                            'size-4',
                                            'text-muted-foreground',
                                        )}
                                    />
                                ) : (
                                    <CalendarDays
                                        className={cn('size-4')}
                                        style={{ color: c.color || undefined }}
                                    />
                                )}
                                <span
                                    className={cn(
                                        'flex-1',
                                        'text-sm',
                                        'truncate',
                                    )}
                                >
                                    {c.name ??
                                        (c.default
                                            ? name
                                            : __(
                                                  '%s’s calendar (busy only)',
                                                  name,
                                              ))}
                                </span>
                                <Button
                                    disabled={listed.has(c.id)}
                                    size="sm"
                                    type="button"
                                    variant="outline"
                                    onClick={() => void add(c)}
                                >
                                    {listed.has(c.id) ? __('Added') : __('Add')}
                                </Button>
                            </div>
                        ))}
                    </div>
                )}
            </DialogContent>
        </Dialog>
    );
}
