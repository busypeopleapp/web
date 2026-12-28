import { useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router';

import { RouterLink } from '@busypeople/app/layouts/router-link';
import { useCompactPage } from '@busypeople/app/layouts/use-compact-page';
import { useIsWorkspaceAdmin } from '@busypeople/app/layouts/use-workspace-admin';
import { IntegrationCalls } from '@busypeople/app/pages/workspace/integrations/calls';
import { IntegrationDeliveries } from '@busypeople/app/pages/workspace/integrations/deliveries';
import { IntegrationNotices } from '@busypeople/app/pages/workspace/integrations/notices';
import { IntegrationOverview } from '@busypeople/app/pages/workspace/integrations/overview';
import {
    IntegrationLogo,
    IntegrationStateBadge,
} from '@busypeople/app/pages/workspace/integrations/parts';
import { useIntegrationFrames } from '@busypeople/app/pages/workspace/integrations/use-integrations';
import usePlatform from '@busypeople/app/platform/use';
import { describeError } from '@busypeople/lib/error/describe';
import {
    getServiceError,
    getServiceErrorCode,
    isConflictError,
    isNotFoundError,
} from '@busypeople/lib/error/service.error';
import { ResterrorsErrorTypeEnum } from '@busypeople/server/client/api';
import {
    Alert,
    AlertDescription,
    AlertTitle,
} from '@busypeople/ui/components/alert';
import { BotBadge } from '@busypeople/ui/components/bot-badge';
import { Button } from '@busypeople/ui/components/button';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import {
    Tabs,
    TabsContent,
    TabsList,
    TabsTrigger,
} from '@busypeople/ui/components/tabs';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQuery from '@busypeople/ui/hooks/api/use-query';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useMissedChanges from '@busypeople/ui/hooks/realtime/use-missed-changes';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

import { ArrowLeft, KeyRound, RotateCw, Settings, Trash2 } from 'lucide-react';
import { toast } from 'sonner';

type Tab = 'calls' | 'deliveries' | 'overview';

/**
 * One integration, for the workspace's admins: what it needs from them,
 * what it may do and receive, its webhook's deliveries and the calls it
 * made, and its settings, setup, secret and removal. Its setup sends the browser
 * back here.
 */
const IntegrationPage = () => {
    const { __ } = useI18N();
    const { integrationId = '' } = useParams();
    const [params, setParams] = useSearchParams();
    const navigate = useNavigate();
    const { integrations: api } = useAPI();
    const { workspace } = useWorkspace();
    const { kind, openExternal } = usePlatform();
    const { getLogger } = useLogger();
    const isAdmin = useIsWorkspaceAdmin({ instanceAdmins: false });
    const [round, setRound] = useState(0);
    const [busy, setBusy] = useState(false);
    // Removed, here or elsewhere.
    const [removed, setRemoved] = useState(false);
    const workspaceId = workspace?.id ?? '';

    const { data, error, loading } = useAPIQuery(
        () =>
            isAdmin && workspaceId && integrationId
                ? api.integrationsIdGet(workspaceId, integrationId)
                : Promise.resolve({ data: null }),
        [api, integrationId, isAdmin, workspaceId, /* effect dep */ round],
        '@busypeople/app/pages/workspace/integrations/page:integration',
    );

    useIntegrationFrames({
        onDeleted: (id) => {
            if (id === integrationId) setRemoved(true);
        },
        onUpdated: (id) => {
            if (id === integrationId) setRound((r) => r + 1);
        },
    });
    useMissedChanges(() => setRound((r) => r + 1));

    const asked = params.get('tab');
    const tab: Tab =
        asked === 'calls' || (asked === 'deliveries' && data?.webhook)
            ? asked
            : 'overview';
    const setTab = (next: string) =>
        setParams(
            (p) => {
                if (next === 'overview') p.delete('tab');
                else p.set('tab', next);
                return p;
            },
            { replace: true },
        );

    useCompactPage({
        description: data?.description ?? '',
        title: data?.name ?? __('Integration'),
    });

    const log = (what: string, err: unknown) =>
        getLogger('@busypeople/app/pages/workspace/integrations/page').debug(
            `failed to ${what}`,
            { integration: integrationId, ...describeError(err) },
        );

    // Its own settings, on its site, in a new tab: opened at once (in the
    // click, so popup blockers let it), sent there once the server answers.
    // The address signs the admin in there, once: asked for on each click,
    // never kept, logged or shown.
    const openSettings = async () => {
        // The desktop app opens it in the user's browser.
        const tab = kind === 'web' ? window.open('', '_blank') : null;
        if (kind === 'web' && !tab) {
            toast.error(
                __('The new tab was blocked: allow pop-ups for BusyPeople.'),
            );
            return;
        }
        setBusy(true);
        try {
            const res = await api.integrationsIdSettingsPost(
                workspaceId,
                integrationId,
            );
            const url = res.data.settings_redirect;
            if (tab) {
                // Its site can't reach back to this page.
                tab.opener = null;
                tab.location.replace(url);
            } else {
                openExternal(url);
            }
        } catch (err) {
            tab?.close();
            log('open the settings', err);
            toast.error(
                getServiceError(err)?.message ??
                    __('The settings couldn’t be opened.'),
            );
            // No longer possible: the button follows.
            if (
                isConflictError(err) ||
                getServiceErrorCode(err) ===
                    ResterrorsErrorTypeEnum.IntegrationsOff
            ) {
                setRound((r) => r + 1);
            }
        } finally {
            setBusy(false);
        }
    };

    // The code lasts 5 minutes: asked for on the click.
    const setupAgain = async () => {
        setBusy(true);
        try {
            const res = await api.integrationsIdSetupPost(
                workspaceId,
                integrationId,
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

    const rotate = async () => {
        setBusy(true);
        try {
            const res = await api.integrationsIdSecretPost(
                workspaceId,
                integrationId,
            );
            // Stopped until set up again, on its site.
            openExternal(res.data.setup_redirect);
        } catch (err) {
            setBusy(false);
            log('rotate the secret', err);
            toast.error(
                getServiceError(err)?.message ??
                    __('The secret couldn’t be changed.'),
            );
        }
    };

    const remove = async () => {
        setBusy(true);
        try {
            await api.integrationsIdDelete(workspaceId, integrationId);
            toast.success(__('Integration removed.'));
            void navigate('/workspace/integrations');
        } catch (err) {
            setBusy(false);
            log('remove the integration', err);
            toast.error(
                getServiceError(err)?.message ??
                    __('The integration couldn’t be removed.'),
            );
        }
    };

    const back = (
        <Button asChild className={cn('self-start')} size="sm" variant="ghost">
            <RouterLink href="/workspace/integrations">
                <ArrowLeft aria-hidden />
                {__('Integrations')}
            </RouterLink>
        </Button>
    );

    if (!isAdmin) {
        return (
            <Alert>
                <AlertDescription>
                    {__('Only workspace admins can manage its integrations.')}
                </AlertDescription>
            </Alert>
        );
    }
    if (removed || (error && isNotFoundError(error))) {
        return (
            <div className={cn('flex', 'flex-col', 'gap-4')}>
                {back}
                <Alert>
                    <AlertDescription>
                        {__('This integration was removed.')}
                    </AlertDescription>
                </Alert>
            </div>
        );
    }
    if (error && !data) {
        return (
            <div className={cn('flex', 'flex-col', 'gap-4')}>
                {back}
                <Alert variant="destructive">
                    <AlertTitle>{__('Error')}</AlertTitle>
                    <AlertDescription>
                        {__('The integration couldn’t be loaded.')}
                    </AlertDescription>
                </Alert>
            </div>
        );
    }
    if (!data || (loading && !data)) {
        return <Skeleton className={cn('h-96', 'rounded-xl')} />;
    }

    return (
        <div
            className={cn('flex', 'flex-col', 'gap-6')}
            data-slot="integration-page"
            data-state={data.state}
        >
            {back}
            <div className={cn('flex', 'flex-wrap', 'gap-4', 'items-center')}>
                <IntegrationLogo
                    name={data.name}
                    size="xl"
                    src={data.logo_url}
                />
                <div
                    className={cn(
                        'flex',
                        'flex-1',
                        'flex-col',
                        'gap-1',
                        'min-w-0',
                    )}
                >
                    <h2 className={cn('font-semibold', 'text-xl', 'truncate')}>
                        {data.name}
                    </h2>
                    <div
                        className={cn(
                            'flex',
                            'flex-wrap',
                            'gap-2',
                            'items-center',
                            'text-muted-foreground',
                            'text-sm',
                        )}
                    >
                        <span>@{data.handle}</span>
                        <BotBadge />
                        <IntegrationStateBadge integration={data} />
                    </div>
                </div>
            </div>
            <IntegrationNotices
                integration={data}
                onChanged={() => setRound((r) => r + 1)}
            />
            <Tabs value={tab} onValueChange={setTab}>
                <TabsList>
                    <TabsTrigger value="overview">{__('Overview')}</TabsTrigger>
                    {data.webhook && (
                        <TabsTrigger value="deliveries">
                            {__('Deliveries')}
                        </TabsTrigger>
                    )}
                    <TabsTrigger value="calls">{__('Calls')}</TabsTrigger>
                </TabsList>
                <TabsContent className={cn('pt-4')} value="overview">
                    <IntegrationOverview integration={data} />
                    <section
                        className={cn(
                            'border-t',
                            'flex',
                            'flex-col',
                            'gap-3',
                            'mt-8',
                            'pt-6',
                        )}
                    >
                        <h3 className={cn('font-medium')}>{__('Manage')}</h3>
                        <div className={cn('flex', 'flex-wrap', 'gap-2')}>
                            {data.can_open_settings && (
                                <Button
                                    disabled={busy}
                                    variant="outline"
                                    onClick={() => void openSettings()}
                                >
                                    <Settings aria-hidden />
                                    {__('Settings')}
                                </Button>
                            )}
                            {data.state !== 'setup_pending' && (
                                <Button
                                    disabled={busy}
                                    variant="outline"
                                    onClick={() => void setupAgain()}
                                >
                                    <RotateCw aria-hidden />
                                    {__('Run its setup again')}
                                </Button>
                            )}
                            <Button
                                confirmOnClick={{
                                    message: __(
                                        'It stops at once, until its setup is run again on its site, where you’ll be sent.',
                                    ),
                                    title: __('Change its secret?'),
                                }}
                                disabled={busy}
                                variant="outline"
                                onClick={() => void rotate()}
                            >
                                <KeyRound aria-hidden />
                                {__('Change its secret')}
                            </Button>
                            <Button
                                confirmOnClick={{
                                    message: __(
                                        'Its bot leaves the workspace and it stops receiving events. What it wrote stays, shown as written by a removed bot.',
                                    ),
                                    title: __('Remove %s?', data.name),
                                }}
                                disabled={busy}
                                variant="destructive"
                                onClick={() => void remove()}
                            >
                                <Trash2 aria-hidden />
                                {__('Remove')}
                            </Button>
                        </div>
                    </section>
                </TabsContent>
                {data.webhook && (
                    <TabsContent className={cn('pt-4')} value="deliveries">
                        <IntegrationDeliveries integrationId={data.id} />
                    </TabsContent>
                )}
                <TabsContent className={cn('pt-4')} value="calls">
                    <IntegrationCalls integrationId={data.id} />
                </TabsContent>
            </Tabs>
        </div>
    );
};

export default IntegrationPage;
