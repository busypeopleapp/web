import { useState } from 'react';

import {
    EventList,
    ScopeList,
    StoppedReason,
} from '@busypeople/app/pages/workspace/integrations/parts';
import {
    asSwitch,
    sortAdded,
} from '@busypeople/app/pages/workspace/integrations/schema';
import { useScopeDescriptions } from '@busypeople/app/pages/workspace/integrations/use-integrations';
import usePlatform from '@busypeople/app/platform/use';
import { describeError } from '@busypeople/lib/error/describe';
import {
    getServiceError,
    getServiceErrorCode,
} from '@busypeople/lib/error/service.error';
import { formatDateTimeLocalized } from '@busypeople/lib/time/format';
import {
    type IntegrationsIntegrationOutput,
    ResterrorsErrorTypeEnum,
} from '@busypeople/server/client/api';
import {
    Alert,
    AlertDescription,
    AlertTitle,
} from '@busypeople/ui/components/alert';
import { Button } from '@busypeople/ui/components/button';
import useAPI from '@busypeople/ui/hooks/api/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

import { toast } from 'sonner';

type Integration = IntegrationsIntegrationOutput;

interface INoticesProps {
    /** On the list: shorter, the update's details on its page. */
    compact?: boolean;
    integration: Integration;
    /** Changed here: read it again. */
    onChanged: () => void;
}

/**
 * What an integration needs from an admin, each with its action: stopped
 * (by which switch), its setup to finish, an update to approve, its
 * webhook failing or paused, its manifest unreadable.
 */
export function IntegrationNotices({
    compact,
    integration,
    onChanged,
}: INoticesProps) {
    const { __, locale } = useI18N();
    const { integrations: api } = useAPI();
    const { workspace } = useWorkspace();
    const { openExternal } = usePlatform();
    const { getLogger } = useLogger();
    const descriptions = useScopeDescriptions();
    const [busy, setBusy] = useState(false);
    const workspaceId = workspace?.id ?? '';
    const { state, update, webhook } = integration;
    const log = (what: string, err: unknown) =>
        getLogger('@busypeople/app/pages/workspace/integrations/notices').debug(
            `failed to ${what}`,
            {
                integration: integration.id,
                ...describeError(err),
            },
        );

    // The code lasts 5 minutes: asked for on the click.
    const setup = async () => {
        setBusy(true);
        try {
            const res = await api.integrationsIdSetupPost(
                workspaceId,
                integration.id,
            );
            openExternal(res.data.setup_redirect);
        } catch (err) {
            setBusy(false);
            log('start the setup', err);
            toast.error(
                getServiceError(err)?.message ??
                    __('The setup couldn’t be started.'),
            );
        }
    };

    const approve = async () => {
        if (!update) return;
        setBusy(true);
        try {
            await api.integrationsIdApprovePost(workspaceId, integration.id, {
                manifest_digest: update.manifest_digest,
            });
            toast.success(__('Update approved.'));
            onChanged();
        } catch (err) {
            log('approve the update', err);
            const code = getServiceErrorCode(err);
            if (code === ResterrorsErrorTypeEnum.ManifestChanged) {
                toast.warning(
                    __('A newer update came meanwhile: check it again.'),
                );
            } else if (code === ResterrorsErrorTypeEnum.Conflict) {
                toast.info(__('No update waits anymore.'));
            } else {
                toast.error(
                    getServiceError(err)?.message ??
                        __('The update couldn’t be approved.'),
                );
            }
            onChanged();
        } finally {
            setBusy(false);
        }
    };

    const resume = async () => {
        setBusy(true);
        try {
            await api.integrationsIdWebhooksResumePost(
                workspaceId,
                integration.id,
            );
            toast.success(__('Webhooks resumed.'));
        } catch (err) {
            log('resume the webhooks', err);
            toast.error(
                getServiceErrorCode(err) === ResterrorsErrorTypeEnum.Conflict
                    ? __('The webhooks aren’t paused anymore.')
                    : (getServiceError(err)?.message ??
                          __('The webhooks couldn’t be resumed.')),
            );
        } finally {
            setBusy(false);
            onChanged();
        }
    };

    const notices = [];

    if (state === 'stopped') {
        notices.push(
            <Alert
                data-slot="integration-stopped"
                key="stopped"
                variant="destructive"
            >
                <AlertTitle>{__('Stopped')}</AlertTitle>
                <AlertDescription>
                    <StoppedReason by={asSwitch(integration.stopped_by)} />{' '}
                    {__('It stays added and starts again once they’re on.')}
                </AlertDescription>
            </Alert>,
        );
    }

    if (state === 'setup_pending') {
        notices.push(
            <Alert data-slot="integration-setup-pending" key="setup">
                <AlertTitle>{__('Its setup isn’t finished')}</AlertTitle>
                <AlertDescription>
                    <p>
                        {__(
                            'It does nothing until its setup is finished on its site.',
                        )}
                    </p>
                    <Button
                        className={cn('mt-2')}
                        disabled={busy}
                        size="sm"
                        onClick={() => void setup()}
                    >
                        {__('Finish its setup')}
                    </Button>
                </AlertDescription>
            </Alert>,
        );
    }

    if (update) {
        const scopes = sortAdded(update.scopes, update.added_scopes);
        const events = sortAdded(update.events, update.added_events);
        notices.push(
            <Alert
                data-slot="integration-update"
                key="update"
                variant="warning"
            >
                <AlertTitle>{__('An update waits for approval')}</AlertTitle>
                <AlertDescription>
                    <p>
                        {update.added_scopes.length
                            ? __(
                                  'It asks for more access. Until approved, it keeps what it has.',
                              )
                            : __(
                                  'It asks for more events. Until approved, it keeps what it has.',
                              )}
                    </p>
                    {!compact && (
                        <div
                            className={cn(
                                'flex',
                                'flex-col',
                                'gap-3',
                                'mt-2',
                                'w-full',
                            )}
                        >
                            {update.added_scopes.length > 0 && (
                                <ScopeList
                                    added={update.added_scopes}
                                    descriptions={descriptions}
                                    scopes={scopes}
                                />
                            )}
                            {update.added_events.length > 0 && (
                                <EventList
                                    added={update.added_events}
                                    events={events}
                                />
                            )}
                        </div>
                    )}
                    {!compact && (
                        <Button
                            className={cn('mt-2')}
                            confirmOnClick={{
                                message: __(
                                    'It gets the access and events marked as new.',
                                ),
                                title: __('Approve this update?'),
                            }}
                            disabled={busy}
                            size="sm"
                            onClick={() => void approve()}
                        >
                            {__('Approve the update')}
                        </Button>
                    )}
                </AlertDescription>
            </Alert>,
        );
    }

    if (
        webhook &&
        (webhook.state === 'paused' || state === 'webhooks_paused')
    ) {
        notices.push(
            <Alert
                data-slot="integration-webhooks-paused"
                key="paused"
                variant="destructive"
            >
                <AlertTitle>{__('Its webhook is paused')}</AlertTitle>
                <AlertDescription>
                    <p>
                        {__(
                            'Its site didn’t take events for a day, so they stopped. BusyPeople tries it again every 15 minutes, and resumes once it answers.',
                        )}
                    </p>
                    {webhook.failing_since && (
                        <p>
                            {__(
                                'Failing since %s.',
                                formatDateTimeLocalized(
                                    webhook.failing_since,
                                    locale,
                                ),
                            )}
                        </p>
                    )}
                    <Button
                        className={cn('mt-2')}
                        disabled={busy}
                        size="sm"
                        variant="outline"
                        onClick={() => void resume()}
                    >
                        {__('Resume')}
                    </Button>
                </AlertDescription>
            </Alert>,
        );
    } else if (webhook?.failing_since) {
        notices.push(
            <Alert
                data-slot="integration-webhook-failing"
                key="failing"
                variant="warning"
            >
                <AlertTitle>{__('Its webhook fails')}</AlertTitle>
                <AlertDescription>
                    <p>
                        {__(
                            'Failing since %s.',
                            formatDateTimeLocalized(
                                webhook.failing_since,
                                locale,
                            ),
                        )}
                    </p>
                    <p>
                        {__(
                            'Events are sent again for 24 hours; after a day of failures, its webhook is paused.',
                        )}
                    </p>
                </AlertDescription>
            </Alert>,
        );
    }

    if (integration.manifest_warning) {
        notices.push(
            <Alert
                data-slot="integration-manifest-warning"
                key="manifest"
                variant="warning"
            >
                <AlertTitle>{__('Its manifest can’t be read')}</AlertTitle>
                <AlertDescription>
                    <p>
                        {__(
                            'Since %s. It keeps working with the manifest last read.',
                            formatDateTimeLocalized(
                                integration.manifest_warning.since,
                                locale,
                            ),
                        )}
                    </p>
                    {!compact && (
                        <p className={cn('font-mono', 'text-xs')} lang="en">
                            {integration.manifest_warning.message}
                        </p>
                    )}
                </AlertDescription>
            </Alert>,
        );
    }

    if (!notices.length) return null;
    return (
        <div
            className={cn('flex', 'flex-col', 'gap-3')}
            data-slot="integration-notices"
        >
            {notices}
        </div>
    );
}
