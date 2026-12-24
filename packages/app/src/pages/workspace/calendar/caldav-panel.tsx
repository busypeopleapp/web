import * as React from 'react';
import { useForm } from 'react-hook-form';

import {
    appPasswordSchema,
    type IAppPasswordValues,
} from '@busypeople/app/pages/workspace/calendar/caldav';
import { formatDay } from '@busypeople/app/pages/workspace/calendar/feed';
import { SyncOffNote } from '@busypeople/app/pages/workspace/calendar/sync-off';
import { useCalendarSync } from '@busypeople/app/pages/workspace/calendar/use-calendar-sync';
import { describeError } from '@busypeople/lib/error/describe';
import { getServiceErrorCode } from '@busypeople/lib/error/service.error';
import { setServiceErrors } from '@busypeople/lib/form/set-service-errors';
import type {
    CalendarsAppPasswordOutput as AppPassword,
    CalendarsAppPasswordOutput as AppPasswordItem,
} from '@busypeople/server/client/api';
import {
    Alert,
    AlertDescription,
    AlertTitle,
} from '@busypeople/ui/components/alert';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '@busypeople/ui/components/alert-dialog';
import { Badge } from '@busypeople/ui/components/badge';
import { Button } from '@busypeople/ui/components/button';
import { CopyField } from '@busypeople/ui/components/copy-field';
import {
    Form,
    FormInput,
    FormRootError,
    FormSubmit,
} from '@busypeople/ui/components/form';
import { Label } from '@busypeople/ui/components/label';
import { ReadOnlyNote } from '@busypeople/ui/components/read-only-note';
import { RelativeTime } from '@busypeople/ui/components/relative-time';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import useAPI from '@busypeople/ui/hooks/api/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import useWorkspaceState from '@busypeople/ui/hooks/workspace/use-state';
import { cn } from '@busypeople/ui/lib/utils';

import { zodResolver } from '@hookform/resolvers/zod';
import { Plus, TriangleAlert } from 'lucide-react';

/**
 * A CalDAV account for calendar apps (Apple Calendar, Thunderbird, DAVx5…):
 * all the member's calendars of this workspace, synced, read-only, signed
 * in with app passwords made and revoked here.
 *
 * @param onLinkTab - Opens the "Add by link" tab, for apps without CalDAV.
 */
export function CalDavPanel({ onLinkTab }: { onLinkTab?: () => void }) {
    const { __, __p, locale } = useI18N();
    const { calendars: api } = useAPI();
    const { workspace } = useWorkspace();
    // A read-only workspace: app passwords listed and still working, none
    // created or revoked.
    const { readOnly } = useWorkspaceState();
    // External sync off (the plan, or the admins): no app password made,
    // the ones made before listed as paused, still revocable.
    const sync = useCalendarSync();
    const { getLogger } = useLogger();
    const logger = React.useMemo(
        () => getLogger('@busypeople/app/pages/workspace/calendar:caldav'),
        [getLogger],
    );
    const workspaceId = workspace?.id ?? '';
    const [list, setList] = React.useState<AppPasswordItem[] | null>(null);
    const [listError, setListError] = React.useState(false);
    const [adding, setAdding] = React.useState(false);
    const [created, setCreated] = React.useState<AppPassword | null>(null);
    const [revoking, setRevoking] = React.useState<AppPasswordItem | null>(
        null,
    );
    const [revokeError, setRevokeError] = React.useState<null | string>(null);

    const form = useForm<IAppPasswordValues>({
        defaultValues: { name: '' },
        resolver: zodResolver(appPasswordSchema),
    });
    // Sync went off: its note replaces the form and its refusal.
    const { clearErrors, reset } = form;
    React.useEffect(() => {
        if (!sync.off) return;
        setAdding(false);
        clearErrors('root');
        reset({ name: '' });
    }, [clearErrors, reset, sync.off]);

    // Read on opening: no realtime frame tells about them.
    const load = React.useCallback(() => {
        api.calendarsAppPasswordsGet(workspaceId)
            .then((res) => {
                setList(res.data.list);
                setListError(false);
            })
            .catch((err: unknown) => {
                logger.debug(
                    'could not list app passwords',
                    describeError(err),
                );
                setListError(true);
            });
    }, [api, logger, workspaceId]);
    React.useEffect(() => load(), [load]);

    const onSubmit = async (values: IAppPasswordValues) => {
        try {
            const res = await api.calendarsAppPasswordsPost(workspaceId, {
                name: values.name,
            });
            setCreated(res.data);
            setAdding(false);
            form.reset({ name: '' });
            load();
        } catch (err) {
            logger.debug('could not make an app password', describeError(err));
            sync.refused(err);
            if (getServiceErrorCode(err) === 'Conflict') {
                form.setError('root', {
                    message: __(
                        'You have the most app passwords allowed. Revoke one you no longer use.',
                    ),
                });
                return;
            }
            if (!setServiceErrors(form, err)) {
                form.setError('root', {
                    message: __('The app password could not be created.'),
                });
            }
        }
    };

    const revoke = () => {
        if (!revoking) return;
        setRevokeError(null);
        api.calendarsAppPasswordsIdDelete(workspaceId, revoking.id)
            .catch((err: unknown) => {
                // Gone already: the same.
                if (getServiceErrorCode(err) === 'NotFound') return;
                logger.debug('could not revoke an app password', {
                    ...describeError(err),
                });
                setRevokeError(__('The app password could not be revoked.'));
            })
            .finally(load);
    };

    const muted = cn('text-muted-foreground', 'text-sm');
    const steps: Array<{ app: string; how: string }> = [
        {
            app: __('Mac (Calendar)'),
            how: __(
                'Calendar → Settings → Accounts → + → Other CalDAV account → Account type “Manual”, then paste the user name, password and server address.',
            ),
        },
        {
            app: __('iPhone or iPad'),
            how: __(
                'Settings → Calendar → Accounts → Add account → Other → Add CalDAV account, then paste the server address, user name and password.',
            ),
        },
        {
            app: __('Thunderbird'),
            how: __(
                'New calendar → On the network → user name, then the server address as location: it finds the calendars.',
            ),
        },
        {
            app: __('Android'),
            how: __(
                'Install DAVx5 → Add account → Login with URL and user name, then paste the three fields.',
            ),
        },
    ];

    return (
        <div className={cn('flex', 'flex-col', 'gap-4')}>
            <p className={muted}>
                {__(
                    'Connect a calendar app as an account: all your calendars of this workspace, synced. Each app or device gets its own password, which you can revoke.',
                )}
            </p>

            {created && (
                <div
                    className={cn('flex', 'flex-col', 'gap-3')}
                    data-slot="caldav-created"
                >
                    <div className={cn('flex', 'flex-col', 'gap-1.5')}>
                        <Label>{__('Server')}</Label>
                        <CopyField
                            label={__('Server')}
                            value={created.server_url ?? ''}
                        />
                    </div>
                    <div className={cn('flex', 'flex-col', 'gap-1.5')}>
                        <Label>{__('User name')}</Label>
                        <CopyField
                            label={__('User name')}
                            value={created.username ?? ''}
                        />
                    </div>
                    <div className={cn('flex', 'flex-col', 'gap-1.5')}>
                        <Label>{__('Password')}</Label>
                        <CopyField
                            label={__('Password')}
                            value={created.password ?? ''}
                        />
                    </div>
                    <Alert variant="warning">
                        <TriangleAlert />
                        <AlertTitle>{__('Copy the password now')}</AlertTitle>
                        <AlertDescription>
                            {__('You won’t be able to see it again.')}
                        </AlertDescription>
                    </Alert>
                    <details className={cn('text-sm')}>
                        <summary
                            className={cn('cursor-pointer', 'font-medium')}
                        >
                            {__('How to set it up')}
                        </summary>
                        <dl className={cn('flex', 'flex-col', 'gap-2', 'mt-2')}>
                            {steps.map((step) => (
                                <div key={step.app}>
                                    <dt className={cn('font-medium')}>
                                        {step.app}
                                    </dt>
                                    <dd className={cn('text-muted-foreground')}>
                                        {step.how}
                                    </dd>
                                </div>
                            ))}
                        </dl>
                    </details>
                    <Button
                        className={cn('self-start')}
                        type="button"
                        variant="outline"
                        onClick={() => setCreated(null)}
                    >
                        {__('Done')}
                    </Button>
                </div>
            )}

            {sync.off && (
                <SyncOffNote existing={!!list?.length} off={sync.off} />
            )}
            {readOnly && (
                <ReadOnlyNote className={cn('justify-start', 'px-0')} />
            )}
            {!created &&
                !readOnly &&
                sync.ready &&
                !sync.off &&
                (adding ? (
                    <Form
                        className={cn('flex', 'flex-col', 'gap-3')}
                        form={form}
                        onSubmit={onSubmit}
                    >
                        <FormRootError />
                        <FormInput
                            control={form.control}
                            description={__(
                                'What it’s for, to recognise it later.',
                            )}
                            label={__('App or device')}
                            name="name"
                            placeholder={__('iPhone, Thunderbird at work…')}
                            required
                        />
                        <div className={cn('flex', 'gap-2')}>
                            <FormSubmit>{__('Create password')}</FormSubmit>
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => {
                                    setAdding(false);
                                    form.reset({ name: '' });
                                }}
                            >
                                {__('Cancel')}
                            </Button>
                        </div>
                    </Form>
                ) : (
                    <Button
                        className={cn('self-start')}
                        type="button"
                        onClick={() => setAdding(true)}
                    >
                        <Plus />
                        {__('New app password')}
                    </Button>
                ))}

            {listError && (
                <Alert variant="destructive">
                    <AlertDescription>
                        {__('The app passwords could not be loaded.')}
                    </AlertDescription>
                </Alert>
            )}
            {revokeError && (
                <Alert variant="destructive">
                    <AlertDescription>{revokeError}</AlertDescription>
                </Alert>
            )}
            {list === null && !listError ? (
                <Skeleton className={cn('h-16', 'w-full')} />
            ) : (
                list &&
                list.length > 0 && (
                    <ul
                        className={cn('border-t', 'divide-y')}
                        data-slot="caldav-passwords"
                    >
                        {list.map((item) => (
                            <li
                                className={cn(
                                    'flex',
                                    'gap-3',
                                    'items-center',
                                    'py-2',
                                )}
                                key={item.id}
                            >
                                <div
                                    className={cn(
                                        'flex',
                                        'flex-1',
                                        'flex-col',
                                        'min-w-0',
                                    )}
                                >
                                    <span
                                        className={cn(
                                            'flex',
                                            'gap-2',
                                            'items-center',
                                            'min-w-0',
                                        )}
                                    >
                                        <span
                                            className={cn(
                                                'font-medium',
                                                'truncate',
                                            )}
                                        >
                                            {item.name}
                                        </span>
                                        {sync.off && (
                                            <Badge
                                                className={cn('shrink-0')}
                                                variant="secondary"
                                            >
                                                {__p('calendar-sync', 'Paused')}
                                            </Badge>
                                        )}
                                    </span>
                                    <span
                                        className={cn(
                                            'text-muted-foreground',
                                            'text-xs',
                                        )}
                                    >
                                        {item.last_used_at ? (
                                            <RelativeTime
                                                at={item.last_used_at}
                                                sentence={(ago) =>
                                                    __(
                                                        'Created on %s, last used %s.',
                                                        formatDay(
                                                            item.created_at,
                                                            locale.luxonCode,
                                                        ),
                                                        ago,
                                                    )
                                                }
                                            />
                                        ) : (
                                            __(
                                                'Created on %s, never used yet.',
                                                formatDay(
                                                    item.created_at,
                                                    locale.luxonCode,
                                                ),
                                            )
                                        )}
                                    </span>
                                </div>
                                {!readOnly && (
                                    <Button
                                        size="sm"
                                        type="button"
                                        variant="outline"
                                        onClick={() => setRevoking(item)}
                                    >
                                        {__('Revoke')}
                                    </Button>
                                )}
                            </li>
                        ))}
                    </ul>
                )
            )}

            <p className={muted}>
                {__(
                    'Google Calendar and Outlook don’t support CalDAV accounts: add a calendar to them by link instead.',
                )}{' '}
                {!onLinkTab &&
                    __('Open a calendar’s menu, then “Add to a calendar app”.')}
                {onLinkTab && (
                    <button
                        className={cn('hover:underline', 'text-foreground')}
                        type="button"
                        onClick={onLinkTab}
                    >
                        {__('Add by link')}
                    </button>
                )}
            </p>

            <AlertDialog
                open={!!revoking}
                onOpenChange={(o) => !o && setRevoking(null)}
            >
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>
                            {__('Revoke “%s”?', revoking?.name ?? '')}
                        </AlertDialogTitle>
                        <AlertDialogDescription>
                            {__(
                                'Apps using this password will be disconnected.',
                            )}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>{__('Cancel')}</AlertDialogCancel>
                        <AlertDialogAction
                            className={cn('bg-destructive', 'text-white')}
                            onClick={revoke}
                        >
                            {__('Revoke')}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
}
