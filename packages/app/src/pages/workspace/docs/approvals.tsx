import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';

import {
    APPROVAL_DEFAULTS,
    approvalNote,
    approvalSchema,
    type ApprovalValues,
} from '@busypeople/app/pages/workspace/docs/approval-schema';
import { describeError } from '@busypeople/lib/error/describe';
import {
    isConflictError,
    isForbiddenError,
    isPlanLimitError,
} from '@busypeople/lib/error/service.error';
import { setServiceErrors } from '@busypeople/lib/form/set-service-errors';
import { Button } from '@busypeople/ui/components/button';
import {
    Form,
    FormRootError,
    FormSubmit,
    FormTextarea,
} from '@busypeople/ui/components/form';
import { PageDecision } from '@busypeople/ui/components/page-decision';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQuery from '@busypeople/ui/hooks/api/use-query';
import useAuth from '@busypeople/ui/hooks/auth/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useRealtime from '@busypeople/ui/hooks/realtime/use';
import useMissedChanges from '@busypeople/ui/hooks/realtime/use-missed-changes';
import useWorkspaceSettings from '@busypeople/ui/hooks/workspace-settings/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import useWorkspaceState from '@busypeople/ui/hooks/workspace/use-state';
import { cn } from '@busypeople/ui/lib/utils';

import { zodResolver } from '@hookform/resolvers/zod';
import { Check, MessageSquareWarning, TriangleAlert } from 'lucide-react';
import { toast } from 'sonner';

type Decision = 'approved' | 'changes_requested';

/** Versions looked back for the latest decisions, when the latest has none. */
const LOOK_BACK = 10;

/** Live events that change what's approved: decisions, a new version. */
const RELOADING = new Set(['approvals.changed', 'version.created']);

/**
 * Approvals of a page's latest version: who approved it or asked for
 * changes (its note on a click, which can be made a task), and the user's own decision (reviewers only,
 * when the page has some). A new version starts over: approvals are per
 * version.
 */
export function ApprovalsSection({
    documentId,
    name,
    project,
}: {
    documentId: string;
    /** The page's name. */
    name: string;
    /** The project it's linked to, if any. */
    project: null | string;
}) {
    const { __ } = useI18N();
    const { documents: api } = useAPI();
    const { workspace } = useWorkspace();
    const { user } = useAuth();
    const { subscribe } = useRealtime();
    const { getLogger } = useLogger();
    const workspaceId = workspace?.id ?? '';
    const [round, setRound] = useState(0);
    const [deciding, setDeciding] = useState<Decision | null>(null);

    useEffect(() => {
        if (!workspaceId) return;
        return subscribe((frame) => {
            const event = frame.data as
                undefined | { data?: { document?: string }; type?: string };
            if (
                frame.type === 'document.event' &&
                frame.workspace === workspaceId &&
                RELOADING.has(event?.type ?? '') &&
                event?.data?.document === documentId
            ) {
                setRound((r) => r + 1);
            }
        });
    }, [documentId, subscribe, workspaceId]);
    useMissedChanges(() => setRound((r) => r + 1));

    const approvals = useAPIQuery(
        () => api.documentsDocumentIdApprovalsGet(workspaceId, documentId),
        [api, documentId, round, workspaceId],
        '@busypeople/app/pages/workspace/docs/approvals:list',
    );
    // None on the latest version: the latest decided one, a few versions
    // back, shown as outdated (the page changed since).
    const latestVersion = approvals.data?.version ?? 0;
    const undecided = !!approvals.data && approvals.data.list.length === 0;
    const earlier = useAPIQuery(
        async () => {
            if (!undecided) return { data: null };
            const versions = Array.from(
                { length: Math.min(LOOK_BACK, latestVersion - 1) },
                (_, i) => latestVersion - 1 - i,
            );
            const found = await Promise.all(
                versions.map((version) =>
                    api
                        .documentsDocumentIdApprovalsGet(
                            workspaceId,
                            documentId,
                            version,
                        )
                        .then((res) => res.data)
                        .catch(() => null),
                ),
            );
            return { data: found.find((a) => a?.list.length) ?? null };
        },
        [api, documentId, latestVersion, round, undecided, workspaceId],
        '@busypeople/app/pages/workspace/docs/approvals:earlier',
    );
    // Only reviewers decide, when the page has some.
    const properties = useAPIQuery(
        () => api.documentsDocumentIdPropertiesGet(workspaceId, documentId),
        [api, documentId, round, workspaceId],
        '@busypeople/app/pages/workspace/docs/approvals:reviewers',
    );
    const reviewers = properties.data?.reviewers ?? [];
    // Approvals off in the workspace (its plan): those made still shown.
    const { documents: settings } = useWorkspaceSettings();
    // A read-only workspace: approvals shown, none made.
    const { readOnly } = useWorkspaceState();
    const canDecide =
        !readOnly &&
        settings.approvals &&
        !!user?.id &&
        (reviewers.length === 0 || reviewers.includes(user.id));

    const form = useForm<ApprovalValues>({
        defaultValues: APPROVAL_DEFAULTS,
        resolver: zodResolver(approvalSchema),
    });

    const decide = async (values: ApprovalValues) => {
        const version = approvals.data?.version;
        if (!deciding || !version) return;
        try {
            await api.documentsDocumentIdApprovalsPut(workspaceId, documentId, {
                decision: deciding,
                note: approvalNote(values),
                version,
            });
            setDeciding(null);
            form.reset(APPROVAL_DEFAULTS);
            setRound((r) => r + 1);
        } catch (err) {
            getLogger('@busypeople/app/pages/workspace/docs/approvals').debug(
                'failed to decide on a page',
                describeError(err),
            );
            if (isConflictError(err)) {
                // A newer version came: decided on that one instead.
                toast.error(
                    __(
                        'The page changed meanwhile: look at its latest version.',
                    ),
                );
                setDeciding(null);
                setRound((r) => r + 1);
            } else if (isPlanLimitError(err)) {
                toast.error(
                    __('Approvals aren’t part of this workspace’s plan.'),
                );
                setDeciding(null);
            } else if (isForbiddenError(err)) {
                toast.error(__('Only the page’s reviewers can decide on it.'));
                setDeciding(null);
            } else if (!setServiceErrors(form, err)) {
                form.setError('root', {
                    message: __('Your decision could not be saved.'),
                });
            }
        }
    };

    // The decisions shown: the latest version's, or an earlier one's.
    const outdated = undecided ? (earlier.data ?? null) : null;
    const shownVersion = outdated?.version ?? approvals.data?.version;
    const list = (outdated ?? approvals.data)?.list ?? [];
    const mine = outdated ? undefined : list.find((a) => a.user === user?.id);
    // Off, and nothing decided: nothing to show.
    if (!settings.approvals && list.length === 0) return null;

    return (
        <section
            aria-label={__('Approvals')}
            className={cn('flex', 'flex-col', 'gap-2')}
            data-slot="docs-approvals"
        >
            <h3 className={cn('text-muted-foreground', 'text-sm')}>
                {shownVersion
                    ? __('Approvals of version %d', shownVersion)
                    : __('Approvals')}
            </h3>
            {outdated && (
                <p
                    className={cn(
                        'dark:text-amber-400',
                        'flex',
                        'gap-1.5',
                        'items-start',
                        'text-amber-700',
                        'text-xs',
                    )}
                    data-slot="docs-approvals-outdated"
                >
                    <TriangleAlert
                        aria-hidden
                        className={cn('mt-px', 'shrink-0', 'size-3.5')}
                    />
                    {__(
                        'Changed since (now version %d): read it again before relying on these.',
                        latestVersion,
                    )}
                </p>
            )}
            {list.length === 0 ? (
                <p className={cn('text-muted-foreground', 'text-xs')}>
                    {__('No decision on this version yet.')}
                </p>
            ) : (
                <ul
                    className={cn(
                        'flex',
                        'flex-wrap',
                        'gap-1.5',

                        outdated && 'opacity-60',
                    )}
                >
                    {list.map((a) => (
                        <li key={a.guest?.id ?? a.user}>
                            <PageDecision
                                canMakeTask={!readOnly}
                                decision={a}
                                page={{ id: documentId, name, project }}
                                workspaceId={workspaceId}
                            />
                        </li>
                    ))}
                </ul>
            )}
            {canDecide && approvals.data && !deciding && (
                <div className={cn('flex', 'flex-wrap', 'gap-2')}>
                    <Button
                        disabled={mine?.decision === 'approved'}
                        size="sm"
                        variant="outline"
                        onClick={() => setDeciding('approved')}
                    >
                        <Check />
                        {__('Approve')}
                    </Button>
                    <Button
                        disabled={mine?.decision === 'changes_requested'}
                        size="sm"
                        variant="outline"
                        onClick={() => setDeciding('changes_requested')}
                    >
                        <MessageSquareWarning />
                        {__('Ask for changes')}
                    </Button>
                </div>
            )}
            {deciding && (
                <Form
                    className={cn('flex', 'flex-col', 'gap-2')}
                    form={form}
                    onSubmit={decide}
                >
                    <FormRootError />
                    <FormTextarea
                        control={form.control}
                        label={
                            deciding === 'approved'
                                ? __('Note (optional)')
                                : __('What should change? (optional)')
                        }
                        name="note"
                    />
                    <div className={cn('flex', 'gap-2', 'justify-end')}>
                        <Button
                            size="sm"
                            type="button"
                            variant="ghost"
                            onClick={() => setDeciding(null)}
                        >
                            {__('Cancel')}
                        </Button>
                        <FormSubmit size="sm">
                            {deciding === 'approved'
                                ? __('Approve')
                                : __('Ask for changes')}
                        </FormSubmit>
                    </div>
                </Form>
            )}
        </section>
    );
}
