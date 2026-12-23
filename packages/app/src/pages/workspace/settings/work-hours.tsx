import { useMemo } from 'react';
import { useForm } from 'react-hook-form';

import { MemberPicks } from '@busypeople/app/pages/workspace/chats/member-picks';
import type { WorkHoursField } from '@busypeople/app/pages/workspace/settings/work-hours-keys';
import {
    toWorkHoursInput,
    workHoursSchema,
    type WorkHoursValues,
} from '@busypeople/app/pages/workspace/settings/work-hours-schema';
import { describeError } from '@busypeople/lib/error/describe';
import { getServiceError } from '@busypeople/lib/error/service.error';
import { setServiceErrors } from '@busypeople/lib/form/set-service-errors';
import type { WorkspacesWorkHoursOutput } from '@busypeople/server/client/api';
import { Button } from '@busypeople/ui/components/button';
import {
    Form,
    FormField,
    FormRootError,
    FormSubmit,
} from '@busypeople/ui/components/form';
import { Highlight } from '@busypeople/ui/components/highlight';
import { ReadOnlyNote } from '@busypeople/ui/components/read-only-note';
import { WorkScheduleInput } from '@busypeople/ui/components/work-schedule-input';
import useAPI from '@busypeople/ui/hooks/api/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import useWorkspaceState from '@busypeople/ui/hooks/workspace/use-state';
import { cn } from '@busypeople/ui/lib/utils';

import { zodResolver } from '@hookform/resolvers/zod';

/** The most exempt members the server takes. */
const MAX_EXEMPT = 500;

interface IWorkHoursInspectorProps {
    /** Its category's title. */
    category?: string;
    /** Changes it (a workspace admin); else read only. */
    editable: boolean;
    field: WorkHoursField;
    /** What the list was searched for: marked here too. */
    highlight?: string;
    /** The working hours, as read from the server. */
    hours: WorkspacesWorkHoursOutput;
    /** Saved: the working hours as the server returned them. */
    onSaved: (hours: WorkspacesWorkHoursOutput) => void;
    title: string;
}

/**
 * The workspace's working days and hours, or the members its blocks outside
 * of them don't apply to, to read and change.
 */
export function WorkHoursInspector({
    category,
    editable: admin,
    field,
    highlight = '',
    hours,
    onSaved,
    title,
}: IWorkHoursInspectorProps) {
    const { __, __p } = useI18N();
    const { workspaces: api } = useAPI();
    const { workspace } = useWorkspace();
    const { getLogger } = useLogger();
    const { readOnly } = useWorkspaceState();
    const editable = admin && !readOnly;

    const schema = useMemo(
        () =>
            workHoursSchema(
                __p(
                    'work-hours',
                    'Give each range a start and a later end, without overlaps in a day.',
                ),
            ),
        [__p],
    );
    const form = useForm<WorkHoursValues>({
        defaultValues: { exempt: hours.exempt, schedule: hours.schedule },
        resolver: zodResolver(schema),
    });

    const save = async (values: WorkHoursValues) => {
        if (!workspace) return;
        try {
            // Both parts are saved together: the other one read again, so
            // another admin's change to it isn't undone.
            const latest = await api.workspacesWorkHoursGet(workspace.id);
            const res = await api.workspacesWorkHoursPut(
                workspace.id,
                toWorkHoursInput(field, values, latest.data),
            );
            onSaved(res.data);
        } catch (err) {
            getLogger(
                '@busypeople/app/pages/workspace/settings/work-hours:save',
            ).debug('failed to save the working hours', {
                field,
                ...describeError(err),
            });
            // Someone exempt left the workspace since: the server refuses
            // the list, which isn't on this form.
            if (field === 'schedule' && getServiceError(err)?.fields?.exempt) {
                form.setError('root', {
                    message: __p(
                        'work-hours',
                        'An exempt member is no longer in the workspace. Remove them from the exempt members, then save the hours again.',
                    ),
                });
                return;
            }
            if (!setServiceErrors(form, err)) {
                form.setError('root', {
                    message: __p(
                        'work-hours',
                        'The working hours could not be saved.',
                    ),
                });
            }
        }
    };

    const dirty = form.formState.isDirty;
    const blocks = Object.values(hours.restrictions).some(Boolean);

    return (
        <div
            className={cn('flex', 'flex-col', 'gap-5', 'p-5')}
            data-slot="work-hours-inspector"
        >
            <div className={cn('flex', 'flex-col', 'gap-1.5')}>
                {category && (
                    <span className={cn('text-muted-foreground', 'text-xs')}>
                        {category}
                    </span>
                )}
                <h2
                    className={cn('font-semibold', 'text-lg', 'tracking-tight')}
                >
                    <Highlight query={highlight} text={title} />
                </h2>
                <p className={cn('text-muted-foreground', 'text-sm')}>
                    {field === 'schedule'
                        ? __p(
                              'work-hours',
                              'The days and hours the workspace works, in its time zone: %s.',
                              hours.time_zone,
                          )
                        : __p(
                              'work-hours',
                              'What is blocked outside working hours stays open to these members. Workspace admins are blocked too, unless they are here.',
                          )}
                </p>
                {!blocks && (
                    <p className={cn('text-muted-foreground', 'text-sm')}>
                        {__p(
                            'work-hours',
                            'Nothing is blocked outside working hours for now.',
                        )}
                    </p>
                )}
            </div>

            <Form
                className={cn('flex', 'flex-col', 'gap-3')}
                form={form}
                onSubmit={save}
            >
                {field === 'schedule' ? (
                    <FormField
                        control={form.control}
                        label={__p('work-hours', 'Days and hours')}
                        name="schedule"
                    >
                        {({ field: { onChange, value }, id, invalid }) => (
                            <WorkScheduleInput
                                disabled={!editable}
                                id={id}
                                invalid={invalid}
                                value={value}
                                onChange={onChange}
                            />
                        )}
                    </FormField>
                ) : (
                    <FormField
                        control={form.control}
                        label={__p('work-hours', 'Members')}
                        name="exempt"
                    >
                        {({ field: { onChange, value }, id }) => (
                            <MemberPicks
                                disabled={!editable}
                                id={id}
                                max={MAX_EXEMPT}
                                self
                                value={value}
                                onChange={onChange}
                            />
                        )}
                    </FormField>
                )}
                <FormRootError />
                {admin && readOnly && (
                    <ReadOnlyNote className={cn('justify-start', 'px-0')} />
                )}
                {editable && (
                    <div className={cn('flex', 'flex-wrap', 'gap-2')}>
                        <FormSubmit disabled={!dirty}>{__('Save')}</FormSubmit>
                        {dirty && (
                            <Button
                                type="button"
                                variant="ghost"
                                onClick={() => form.reset()}
                            >
                                {__('Cancel')}
                            </Button>
                        )}
                    </div>
                )}
            </Form>
        </div>
    );
}
