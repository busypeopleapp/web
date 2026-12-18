import * as React from 'react';
import { useForm } from 'react-hook-form';

import { domainToUnicode } from '@busypeople/lib/domains/punycode';
import { describeError } from '@busypeople/lib/error/describe';
import {
    getServiceError,
    isDomainNotVerifiedError,
    isDomainTakenError,
    isNotFoundError,
    isRateLimitError,
} from '@busypeople/lib/error/service.error';
import { setServiceErrors } from '@busypeople/lib/form/set-service-errors';
import {
    DATETIME_FULL,
    formatDateTimeLocalized,
} from '@busypeople/lib/time/format';
import type { WorkspacesDomainOutput } from '@busypeople/server/client/api';
import { zWorkspacesPostDomainInput } from '@busypeople/server/zod/zod.gen';
import { Alert, AlertDescription } from '@busypeople/ui/components/alert';
import { Badge } from '@busypeople/ui/components/badge';
import { Button } from '@busypeople/ui/components/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@busypeople/ui/components/card';
import {
    Collapsible,
    CollapsibleContent,
    CollapsibleTrigger,
} from '@busypeople/ui/components/collapsible';
import { CopyButton } from '@busypeople/ui/components/copy-button';
import {
    Form,
    FormInput,
    FormRootError,
    FormSubmit,
} from '@busypeople/ui/components/form';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQuery from '@busypeople/ui/hooks/api/use-query';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useRateLimitMessage from '@busypeople/ui/hooks/i18n/use-rate-limit-message';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

import { zodResolver } from '@hookform/resolvers/zod';
import { ChevronDown, Globe } from 'lucide-react';
import * as z from 'zod';

type Domain = WorkspacesDomainOutput;

const LOGGER = '@busypeople/ui/components/verified-domains';

// A domain name, trimmed; the server checks the rest (and the limit).
const schema = zWorkspacesPostDomainInput.extend({
    domain: zWorkspacesPostDomainInput.shape.domain.trim().min(1),
});
type Values = z.infer<typeof schema>;

interface IVerifiedDomainsProps {
    /** Changes nothing (a read-only workspace): the list only. */
    readOnly?: boolean;
}

/**
 * The domains the workspace proves it owns, for its admins: each with its
 * status (pending, verified, suspended), the DNS TXT record that proves it
 * (to copy), its verification and removal; and a form to add one. Verified
 * domains let the workspace's own identity providers sign in emails of
 * those domains.
 */
function VerifiedDomains({ readOnly = false }: IVerifiedDomainsProps) {
    const { __ } = useI18N();
    const { workspaces: api } = useAPI();
    const { getLogger } = useLogger();
    const { workspace } = useWorkspace();
    const workspaceId = workspace?.id;
    const [round, setRound] = React.useState(0);
    const refresh = () => setRound((r) => r + 1);

    const { data, error } = useAPIQuery(
        () =>
            workspaceId
                ? api.workspacesDomainsGet(workspaceId)
                : Promise.resolve({ data: null }),
        [api, workspaceId, /* effect dep */ round],
        LOGGER,
    );

    const form = useForm<Values>({
        defaultValues: { domain: '' },
        resolver: zodResolver(schema),
    });

    const onSubmit = async (values: Values) => {
        if (!workspaceId) return;
        try {
            await api.workspacesDomainsPost(workspaceId, values);
            form.reset({ domain: '' });
            refresh();
        } catch (err) {
            getLogger(LOGGER).debug('domain not added', describeError(err));
            if (
                !setServiceErrors(form, err, {
                    conflict: {
                        field: 'domain',
                        message: __('This domain is already added.'),
                    },
                })
            ) {
                form.setError('root', {
                    message: __('An error occurred, please try again.'),
                });
            }
        }
    };

    if (error && !data) {
        return (
            <Alert variant="destructive">
                <AlertDescription>
                    {__('The domains could not be loaded.')}
                </AlertDescription>
            </Alert>
        );
    }
    if (!data) return <Skeleton className={cn('h-48', 'rounded-xl')} />;

    return (
        <div
            className={cn('flex', 'flex-col', 'gap-6')}
            data-slot="verified-domains"
        >
            {data.list.length ? (
                <ul
                    aria-label={__('Domains')}
                    className={cn('flex', 'flex-col', 'gap-4')}
                >
                    {data.list.map((domain) => (
                        <DomainItem
                            domain={domain}
                            key={domain.id}
                            readOnly={readOnly}
                            onChanged={refresh}
                        />
                    ))}
                </ul>
            ) : (
                <p className={cn('text-muted-foreground', 'text-sm')}>
                    {__('No domain yet.')}
                </p>
            )}

            {!readOnly && (
                <Card>
                    <CardHeader>
                        <CardTitle>{__('Add a domain')}</CardTitle>
                        <CardDescription>
                            {__(
                                'A domain the workspace owns. You then prove it with a DNS record.',
                            )}
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <Form
                            className={cn(
                                'flex',
                                'flex-col',
                                'gap-3',
                                'sm:flex-row',
                                'sm:items-start',
                            )}
                            form={form}
                            onSubmit={onSubmit}
                        >
                            <div className={cn('flex-1')}>
                                <FormRootError />
                                <FormInput
                                    autoComplete="off"
                                    control={form.control}
                                    label={__('Domain name')}
                                    name="domain"
                                    placeholder="example.com"
                                    required
                                />
                            </div>
                            <FormSubmit className={cn('sm:mt-6')}>
                                {__('Add')}
                            </FormSubmit>
                        </Form>
                    </CardContent>
                </Card>
            )}
        </div>
    );
}

interface IDomainItemProps {
    domain: Domain;
    onChanged: () => void;
    readOnly: boolean;
}

/** One domain: its status, its record, its verification and removal. */
function DomainItem({ domain, onChanged, readOnly }: IDomainItemProps) {
    const { __, __p, locale } = useI18N();
    const rateLimitMessage = useRateLimitMessage();
    const { workspaces: api } = useAPI();
    const { getLogger } = useLogger();
    const { workspace } = useWorkspace();
    const [busy, setBusy] = React.useState(false);
    const [failure, setFailure] = React.useState<null | string>(null);
    // The record stays on view until verified; then on demand.
    const verified = domain.status === 'verified';
    const [recordOpen, setRecordOpen] = React.useState(!verified);

    const shown = domainToUnicode(domain.domain);
    const date = (iso: string) =>
        formatDateTimeLocalized(iso, locale, DATETIME_FULL);

    const verify = async () => {
        if (!workspace) return;
        setBusy(true);
        setFailure(null);
        try {
            await api.workspacesDomainsDomainIdVerifyPost(
                workspace.id,
                domain.id,
            );
            onChanged();
        } catch (err) {
            getLogger(LOGGER).debug('domain not verified', {
                domain: domain.domain,
                ...describeError(err),
            });
            if (isDomainNotVerifiedError(err)) {
                // The DNS did not answer: said in the details.
                setFailure(
                    getServiceError(err)?.details?.length
                        ? __(
                              'The DNS of this domain did not answer. Try again in a few minutes.',
                          )
                        : __(
                              'The verification record was not found. DNS changes can take time to propagate: try again in a few minutes.',
                          ),
                );
            } else if (isDomainTakenError(err)) {
                setFailure(
                    __('Another workspace has already verified this domain.'),
                );
            } else if (isRateLimitError(err)) {
                setFailure(rateLimitMessage(err));
            } else if (isNotFoundError(err)) {
                onChanged();
            } else {
                setFailure(__('An error occurred, please try again.'));
            }
        } finally {
            setBusy(false);
        }
    };

    const remove = async () => {
        if (!workspace) return;
        try {
            await api.workspacesDomainsDomainIdDelete(workspace.id, domain.id);
        } catch (err) {
            getLogger(LOGGER).debug('domain not removed', {
                domain: domain.domain,
                ...describeError(err),
            });
            if (!isNotFoundError(err)) {
                setFailure(__('The domain could not be removed.'));
                return;
            }
        }
        onChanged();
    };

    // The record's name without the domain: what some DNS providers want.
    const suffix = `.${domain.domain}`;
    const shortName = domain.record_name.endsWith(suffix)
        ? domain.record_name.slice(0, -suffix.length)
        : null;

    return (
        <li aria-label={shown}>
            <Card data-slot="verified-domain">
                <CardHeader>
                    <div
                        className={cn(
                            'flex',
                            'flex-wrap',
                            'gap-2',
                            'items-center',
                            'justify-between',
                        )}
                    >
                        <div
                            className={cn(
                                'flex',
                                'gap-2',
                                'items-center',
                                'min-w-0',
                            )}
                        >
                            <Globe
                                aria-hidden
                                className={cn(
                                    'shrink-0',
                                    'size-5',
                                    'text-muted-foreground',
                                )}
                            />
                            <CardTitle className={cn('truncate')}>
                                {shown}
                            </CardTitle>
                            {domain.status === 'verified' ? (
                                <Badge variant="default">
                                    {__p('domain-status', 'Verified')}
                                </Badge>
                            ) : domain.status === 'suspended' ? (
                                <Badge variant="destructive">
                                    {__p('domain-status', 'Suspended')}
                                </Badge>
                            ) : (
                                <Badge variant="outline">
                                    {__p('domain-status', 'Pending')}
                                </Badge>
                            )}
                        </div>
                        {!readOnly && (
                            <Button
                                confirmOnClick={{
                                    message: __(
                                        'Once removed, the workspace’s identity providers can no longer sign in emails of this domain.',
                                    ),
                                    title: __('Remove %s?', shown),
                                }}
                                size="sm"
                                type="button"
                                variant="outline"
                                onClick={() => void remove()}
                            >
                                {__('Remove')}
                            </Button>
                        )}
                    </div>
                    <CardDescription
                        className={cn('flex', 'flex-col', 'gap-0.5')}
                    >
                        {shown !== domain.domain && (
                            <span className={cn('font-mono', 'text-xs')}>
                                {domain.domain}
                            </span>
                        )}
                        {domain.verified_at && verified && (
                            <span>
                                {__('Verified on %s', date(domain.verified_at))}
                            </span>
                        )}
                        {domain.suspended_at && (
                            <span>
                                {__(
                                    'Suspended on %s',
                                    date(domain.suspended_at),
                                )}
                            </span>
                        )}
                        {domain.last_checked_at &&
                            domain.status !== 'pending' && (
                                <span>
                                    {__(
                                        'Last checked on %s',
                                        date(domain.last_checked_at),
                                    )}
                                </span>
                            )}
                        {domain.status === 'pending' && (
                            <span>
                                {__('Added on %s', date(domain.created))}
                            </span>
                        )}
                    </CardDescription>
                </CardHeader>
                <CardContent className={cn('flex', 'flex-col', 'gap-4')}>
                    {domain.status === 'suspended' && (
                        <Alert variant="warning">
                            <AlertDescription>
                                {__(
                                    'We could not find the verification record during the daily check. Put it back, then verify again; after a week the domain goes back to pending and another workspace can claim it.',
                                )}
                            </AlertDescription>
                        </Alert>
                    )}
                    {failure && (
                        <Alert variant="destructive">
                            <AlertDescription>{failure}</AlertDescription>
                        </Alert>
                    )}
                    <Collapsible open={recordOpen} onOpenChange={setRecordOpen}>
                        {verified && (
                            <CollapsibleTrigger asChild>
                                <Button size="sm" type="button" variant="ghost">
                                    <ChevronDown
                                        aria-hidden
                                        className={cn(
                                            'transition-transform',
                                            recordOpen && 'rotate-180',
                                        )}
                                    />
                                    {__('Verification record')}
                                </Button>
                            </CollapsibleTrigger>
                        )}
                        <CollapsibleContent
                            className={cn('flex', 'flex-col', 'gap-3')}
                        >
                            <p className={cn('text-sm')}>
                                {verified
                                    ? __(
                                          'Keep this TXT record in place: verified domains are checked again every day.',
                                      )
                                    : __(
                                          'At your DNS provider, add a TXT record with this name and value, then click Verify.',
                                      )}
                            </p>
                            <RecordField
                                label={__('Name')}
                                note={
                                    shortName
                                        ? __(
                                              'Some DNS providers want only the part before the domain: %s',
                                              shortName,
                                          )
                                        : undefined
                                }
                                value={domain.record_name}
                            />
                            <RecordField
                                label={__('Value')}
                                value={domain.record_value}
                            />
                        </CollapsibleContent>
                    </Collapsible>
                    {!readOnly && !verified && (
                        <div>
                            <Button
                                disabled={busy}
                                type="button"
                                onClick={() => void verify()}
                            >
                                {__('Verify')}
                            </Button>
                        </div>
                    )}
                </CardContent>
            </Card>
        </li>
    );
}

/** A part of the DNS record, with its copy button. */
function RecordField({
    label,
    note,
    value,
}: {
    label: string;
    note?: string;
    value: string;
}) {
    return (
        <div className={cn('flex', 'flex-col', 'gap-1')}>
            <span className={cn('font-medium', 'text-xs')}>{label}</span>
            <div className={cn('flex', 'gap-2', 'items-center')}>
                <code
                    className={cn(
                        'bg-muted',
                        'break-all',
                        'flex-1',
                        'px-2',
                        'py-1.5',
                        'rounded-md',
                        'text-xs',
                    )}
                >
                    {value}
                </code>
                <CopyButton size="sm" value={value} />
            </div>
            {note && (
                <span className={cn('text-muted-foreground', 'text-xs')}>
                    {note}
                </span>
            )}
        </div>
    );
}

export { VerifiedDomains, type IVerifiedDomainsProps };
