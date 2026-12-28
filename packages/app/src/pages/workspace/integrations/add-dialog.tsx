import { useState } from 'react';
import { useForm } from 'react-hook-form';

import {
    IntegrationLegalLinks,
    IntegrationListingRows,
    IntegrationScreenshots,
    IntegrationTags,
} from '@busypeople/app/pages/workspace/integrations/listing';
import {
    EventList,
    IntegrationLogo,
    ScopeList,
    StoppedReason,
} from '@busypeople/app/pages/workspace/integrations/parts';
import {
    ADD_DEFAULTS,
    addSchema,
    type AddValues,
    manifestProblems,
    offSwitch,
    type Switch,
    toPreviewInput,
} from '@busypeople/app/pages/workspace/integrations/schema';
import { useScopeDescriptions } from '@busypeople/app/pages/workspace/integrations/use-integrations';
import usePlatform from '@busypeople/app/platform/use';
import { describeError } from '@busypeople/lib/error/describe';
import {
    getServiceError,
    getServiceErrorCode,
} from '@busypeople/lib/error/service.error';
import { setServiceErrors } from '@busypeople/lib/form/set-service-errors';
import {
    type IntegrationsPreviewOutput,
    ResterrorsErrorTypeEnum,
} from '@busypeople/server/client/api';
import {
    Alert,
    AlertDescription,
    AlertTitle,
} from '@busypeople/ui/components/alert';
import { Button } from '@busypeople/ui/components/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@busypeople/ui/components/dialog';
import {
    Form,
    FormInput,
    FormRootError,
    FormSubmit,
} from '@busypeople/ui/components/form';
import { InstanceContact } from '@busypeople/ui/components/instance-contact';
import useAPI from '@busypeople/ui/hooks/api/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

import { zodResolver } from '@hookform/resolvers/zod';
import { ExternalLink } from 'lucide-react';

interface IIntegrationAddDialogProps {
    onOpenChange: (open: boolean) => void;
    open: boolean;
}

/** The host of a URL, or the URL itself when it can't be read. */
function hostOf(url: string | undefined): string {
    if (!url) return '';
    try {
        return new URL(url).host;
    } catch {
        return url;
    }
}

/**
 * A manifest's logo, in the API's answer; an older server only gives its
 * URL, on the integration's own server. `null`: none that can be used.
 */
function logoOf(
    manifest: Partial<Pick<IntegrationsPreviewOutput, 'logo' | 'logo_url'>>,
): null | string | undefined {
    return manifest.logo === undefined ? manifest.logo_url : manifest.logo;
}

/**
 * Adds an integration by its manifest's URL: the manifest checked and
 * shown first (what it may read and write, what it receives), then, once
 * approved, the browser sent to the integration's site to finish its
 * setup; it comes back to the integration's page.
 */
export function IntegrationAddDialog({
    onOpenChange,
    open,
}: IIntegrationAddDialogProps) {
    const { __, __p } = useI18N();
    const { integrations: api } = useAPI();
    const { workspace } = useWorkspace();
    const { openExternal } = usePlatform();
    const { getLogger } = useLogger();
    const descriptions = useScopeDescriptions();
    // The manifest checked, for the admin to approve.
    const [preview, setPreview] = useState<{
        manifest: IntegrationsPreviewOutput;
        url: string;
    } | null>(null);
    // Its problems, in the server's words (for its developer).
    const [problems, setProblems] = useState<null | string[]>(null);
    // The manifest changed between the preview and the approval.
    const [changed, setChanged] = useState(false);
    const [adding, setAdding] = useState(false);
    const [addError, setAddError] = useState<null | string>(null);
    // Refused while integrations are off: by which switch, when said.
    const [off, setOff] = useState<null | { by: null | Switch }>(null);

    const form = useForm<AddValues>({
        defaultValues: ADD_DEFAULTS,
        resolver: zodResolver(addSchema),
    });

    const change = (next: boolean) => {
        if (!next) {
            form.reset(ADD_DEFAULTS);
            setPreview(null);
            setProblems(null);
            setChanged(false);
            setAddError(null);
            setOff(null);
        }
        onOpenChange(next);
    };

    /**
     * A refusal both steps share: integrations off (said apart), or as
     * many as the workspace may have. `true` when it was one.
     */
    const refused = (err: unknown): boolean => {
        const code = getServiceErrorCode(err);
        if (code === ResterrorsErrorTypeEnum.IntegrationsOff) {
            setPreview(null);
            setOff({ by: offSwitch(err) });
            return true;
        }
        if (code === ResterrorsErrorTypeEnum.PlanQuota) {
            setPreview(null);
            form.setError('root', {
                message: __(
                    'The workspace has as many integrations as it may. Remove one first.',
                ),
                type: 'plan',
            });
            return true;
        }
        return false;
    };

    const onPreview = async (values: AddValues) => {
        if (!workspace) return;
        setProblems(null);
        setChanged(false);
        setAddError(null);
        setOff(null);
        const input = toPreviewInput(values);
        try {
            const res = await api.integrationsPreviewPost(workspace.id, input);
            setPreview({ manifest: res.data, url: input.manifest_url });
        } catch (err) {
            getLogger(
                '@busypeople/app/pages/workspace/integrations/add-dialog:preview',
            ).debug('failed to preview an integration', describeError(err));
            const listed = manifestProblems(err);
            if (listed) {
                setProblems(listed);
                form.setError('manifest_url', {
                    message: __('This manifest is invalid.'),
                });
                return;
            }
            if (refused(err)) return;
            if (
                getServiceErrorCode(err) ===
                ResterrorsErrorTypeEnum.ManifestUnreachable
            ) {
                form.setError('manifest_url', {
                    message: __(
                        'The manifest couldn’t be fetched from this URL.',
                    ),
                });
                return;
            }
            const handled = setServiceErrors(form, err, {
                conflict: {
                    field: 'manifest_url',
                    message: __('This integration is already added.'),
                },
            });
            if (!handled) {
                form.setError('root', {
                    message: __('The manifest couldn’t be checked.'),
                });
            }
        }
    };

    const onApprove = async () => {
        if (!workspace || !preview) return;
        setAdding(true);
        setAddError(null);
        try {
            const res = await api.integrationsPost(workspace.id, {
                manifest_digest: preview.manifest.manifest_digest,
                manifest_url: preview.url,
            });
            // Its setup, on its site: it sends the browser back here.
            openExternal(res.data.setup_redirect);
        } catch (err) {
            getLogger(
                '@busypeople/app/pages/workspace/integrations/add-dialog:add',
            ).debug('failed to add an integration', describeError(err));
            setAdding(false);
            if (
                getServiceErrorCode(err) ===
                ResterrorsErrorTypeEnum.ManifestChanged
            ) {
                // Read again: the admin approves what is there now.
                setChanged(true);
                try {
                    const res = await api.integrationsPreviewPost(
                        workspace.id,
                        { manifest_url: preview.url },
                    );
                    setPreview({ manifest: res.data, url: preview.url });
                } catch (again) {
                    setPreview(null);
                    void onPreview({ manifest_url: preview.url });
                    getLogger(
                        '@busypeople/app/pages/workspace/integrations/add-dialog:add',
                    ).debug(
                        'failed to preview a changed manifest',
                        describeError(again),
                    );
                }
                return;
            }
            if (refused(err)) return;
            setAddError(
                getServiceError(err)?.message ??
                    __('The integration couldn’t be added.'),
            );
        }
    };

    const rootError = form.formState.errors.root;
    const manifest = preview?.manifest;

    return (
        <Dialog open={open} onOpenChange={change}>
            <DialogContent
                className={cn(
                    'flex',
                    'flex-col',
                    'overflow-y-hidden',
                    'sm:max-w-xl',
                )}
                data-slot="integration-add-dialog"
            >
                <DialogHeader>
                    <DialogTitle>{__('Add an integration')}</DialogTitle>
                    <DialogDescription>
                        {manifest
                            ? __(
                                  'Check what it asks for. Once added, its bot joins the workspace, and you finish its setup on its site.',
                              )
                            : __(
                                  'Paste the URL of the integration’s manifest, as its developer gives it.',
                              )}
                    </DialogDescription>
                </DialogHeader>
                {manifest && preview ? (
                    <>
                        <div
                            className={cn(
                                '-mx-6',
                                'flex',
                                'flex-col',
                                'gap-4',
                                'min-h-0',
                                'overflow-y-auto',
                                'px-6',
                                'py-1',
                            )}
                            data-slot="integration-preview"
                        >
                            {changed && (
                                <Alert variant="warning">
                                    <AlertDescription>
                                        {__(
                                            'The manifest changed since you checked it: here it is as it is now.',
                                        )}
                                    </AlertDescription>
                                </Alert>
                            )}
                            {addError && (
                                <Alert variant="destructive">
                                    <AlertDescription>
                                        {addError}
                                    </AlertDescription>
                                </Alert>
                            )}
                            <div
                                className={cn('flex', 'gap-3', 'items-center')}
                            >
                                <IntegrationLogo
                                    name={manifest.name}
                                    src={logoOf(manifest)}
                                />
                                <div
                                    className={cn(
                                        'flex',
                                        'flex-col',
                                        'min-w-0',
                                    )}
                                >
                                    <span className={cn('font-semibold')}>
                                        {manifest.name}
                                    </span>
                                    {manifest.summary && (
                                        <span
                                            className={cn(
                                                'text-muted-foreground',
                                                'text-sm',
                                            )}
                                            data-slot="integration-summary"
                                        >
                                            {manifest.summary}
                                        </span>
                                    )}
                                    {manifest.homepage_url && (
                                        <a
                                            className={cn(
                                                'flex',
                                                'gap-1',
                                                'hover:underline',
                                                'items-center',
                                                'text-muted-foreground',
                                                'text-xs',
                                            )}
                                            href={manifest.homepage_url}
                                            rel="noopener noreferrer"
                                            target="_blank"
                                        >
                                            {hostOf(manifest.homepage_url)}
                                            <ExternalLink
                                                aria-hidden
                                                className={cn('size-3')}
                                            />
                                        </a>
                                    )}
                                </div>
                            </div>
                            {manifest.description && (
                                <p
                                    className={cn(
                                        'text-sm',
                                        'whitespace-pre-line',
                                    )}
                                >
                                    {manifest.description}
                                </p>
                            )}
                            <IntegrationTags listing={manifest} />
                            <dl
                                className={cn(
                                    'gap-x-6',
                                    'gap-y-2',
                                    'grid',
                                    'grid-cols-[auto_minmax(0,1fr)]',
                                    'text-sm',
                                )}
                                data-slot="integration-listing"
                            >
                                <IntegrationListingRows listing={manifest} />
                            </dl>
                            <IntegrationScreenshots
                                screenshots={manifest.screenshots}
                            />
                            <section
                                className={cn('flex', 'flex-col', 'gap-2')}
                            >
                                <h3 className={cn('font-medium', 'text-sm')}>
                                    {__('What it may read and write')}
                                </h3>
                                <ScopeList
                                    descriptions={descriptions}
                                    scopes={manifest.scopes}
                                />
                                <p
                                    className={cn(
                                        'text-muted-foreground',
                                        'text-xs',
                                    )}
                                >
                                    {__(
                                        'Only what its bot can see: public projects and channels, and the private ones people add it to.',
                                    )}
                                </p>
                            </section>
                            <section
                                className={cn('flex', 'flex-col', 'gap-2')}
                            >
                                <h3 className={cn('font-medium', 'text-sm')}>
                                    {__('What it is told about')}
                                </h3>
                                <EventList events={manifest.events} />
                                <p
                                    className={cn(
                                        'text-muted-foreground',
                                        'text-xs',
                                    )}
                                >
                                    {manifest.webhook_url
                                        ? __(
                                              'Sent to %s by webhook.',
                                              hostOf(manifest.webhook_url),
                                          )
                                        : __(
                                              'It connects to BusyPeople to receive them: nothing is sent to its site.',
                                          )}
                                </p>
                            </section>
                            <p
                                className={cn(
                                    'text-muted-foreground',
                                    'text-sm',
                                )}
                            >
                                {__(
                                    'Next, you’ll go to %s to finish its setup.',
                                    hostOf(manifest.setup_url),
                                )}
                            </p>
                        </div>
                        {/* What the admin agrees to, by the button. */}
                        <IntegrationLegalLinks
                            className={cn('justify-end', 'shrink-0')}
                            listing={manifest}
                        />
                        <DialogFooter className={cn('shrink-0')}>
                            <Button
                                disabled={adding}
                                type="button"
                                variant="ghost"
                                onClick={() => {
                                    setPreview(null);
                                    setChanged(false);
                                    setAddError(null);
                                }}
                            >
                                {__('Back')}
                            </Button>
                            <Button
                                disabled={adding}
                                type="button"
                                onClick={() => void onApprove()}
                            >
                                {__('Add and set up')}
                            </Button>
                        </DialogFooter>
                    </>
                ) : (
                    <Form
                        className={cn('flex', 'flex-col', 'gap-4', 'min-h-0')}
                        form={form}
                        onSubmit={onPreview}
                    >
                        {off && (
                            <Alert
                                data-slot="integration-add-off"
                                variant="destructive"
                            >
                                <AlertDescription>
                                    <StoppedReason by={off.by} />
                                </AlertDescription>
                            </Alert>
                        )}
                        <FormRootError />
                        {(rootError?.type === 'plan' ||
                            off?.by === 'instance' ||
                            off?.by === 'plan') && <InstanceContact />}
                        <FormInput
                            autoComplete="off"
                            control={form.control}
                            label={__('Manifest URL')}
                            name="manifest_url"
                            placeholder="https://example.com/manifest.json"
                            required
                            type="url"
                        />
                        {problems && (
                            <Alert variant="destructive">
                                <AlertTitle>
                                    {__('Problems found in the manifest')}
                                </AlertTitle>
                                <AlertDescription>
                                    {/* In English, for its developer. */}
                                    <ul
                                        className={cn(
                                            'font-mono',
                                            'list-disc',
                                            'pl-4',
                                            'text-xs',
                                        )}
                                        data-slot="integration-manifest-problems"
                                        lang="en"
                                    >
                                        {problems.map((p) => (
                                            <li key={p}>{p}</li>
                                        ))}
                                    </ul>
                                </AlertDescription>
                            </Alert>
                        )}
                        <DialogFooter className={cn('shrink-0')}>
                            <Button
                                type="button"
                                variant="ghost"
                                onClick={() => change(false)}
                            >
                                {__('Cancel')}
                            </Button>
                            <FormSubmit>
                                {__p('integration-add', 'Check')}
                            </FormSubmit>
                        </DialogFooter>
                    </Form>
                )}
            </DialogContent>
        </Dialog>
    );
}
