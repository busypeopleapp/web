import { useState } from 'react';
import { useForm } from 'react-hook-form';

import {
    ManagedBadge,
    ManagedNotice,
} from '@busypeople/app/pages/admin/managed';
import {
    type IPlanEntry,
    PlanForm,
} from '@busypeople/app/pages/admin/plans/form';
import {
    planFormSchema,
    type PlanFormValues,
    planFormValues,
    toPlanPatchInput,
    toPlanPostInput,
} from '@busypeople/app/pages/admin/plans/schema';
import { describeError } from '@busypeople/lib/error/describe';
import {
    getServiceError,
    isSaaSManagedError,
} from '@busypeople/lib/error/service.error';
import { setServiceErrors } from '@busypeople/lib/form/set-service-errors';
import {
    DATETIME_FULL,
    formatDateTimeLocalized,
} from '@busypeople/lib/time/format';
import type { PlansPlanOutput } from '@busypeople/server/client/api';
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
import { Button } from '@busypeople/ui/components/button';
import { Highlight } from '@busypeople/ui/components/highlight';
import useAPI from '@busypeople/ui/hooks/api/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import { cn } from '@busypeople/ui/lib/utils';

import { zodResolver } from '@hookform/resolvers/zod';
import { Trash2 } from 'lucide-react';

interface IPlanInspectorProps {
    /** The features a plan can include (server's list). */
    features: IPlanEntry[];
    /** What the list was searched for: marked here too. */
    highlight?: string;
    /** The workspace settings a plan can cap (server's list). */
    limits: IPlanEntry[];
    /**
     * Read again after a change the server refused (the SaaS manages it):
     * the plan as it now is.
     */
    onChanged: (plan: PlansPlanOutput) => void;
    /** Deleted: gone from the list. */
    onDeleted: (id: string) => void;
    /** Created or saved: the plan as the server returned it. */
    onSaved: (plan: PlansPlanOutput) => void;
    /** The plan to change; none: a new one. */
    plan: null | PlansPlanOutput;
}

/**
 * A plan, to change or delete; or a new one, to create: its name and usage
 * limits, then when it was created and changed. A plan the SaaS manages is
 * only shown: it is changed there.
 */
export function PlanInspector({
    features,
    highlight = '',
    limits,
    onChanged,
    onDeleted,
    onSaved,
    plan,
}: IPlanInspectorProps) {
    const { __, __n, locale } = useI18N();
    const { plans: api } = useAPI();
    const { getLogger } = useLogger();
    const [deleting, setDeleting] = useState(false);
    const form = useForm<PlanFormValues>({
        defaultValues: planFormValues(plan ?? undefined),
        resolver: zodResolver(planFormSchema),
    });
    const managed = !!plan?.managed;

    // Refused because the SaaS manages it (the server's message is already
    // in a toast): read again, to show it as it is, read-only.
    const refresh = async (current: PlansPlanOutput) => {
        try {
            onChanged((await api.plansIdGet(current.id)).data);
        } catch (err) {
            getLogger(
                '@busypeople/app/pages/admin/plans/inspector:refresh',
            ).debug('failed to read a plan again', describeError(err));
            onChanged({ ...current, managed: true });
        }
    };

    const onSubmit = async (values: PlanFormValues) => {
        const logger = getLogger(
            '@busypeople/app/pages/admin/plans/inspector:onSubmit',
        );
        try {
            const res = plan
                ? await api.plansIdPatch(
                      plan.id,
                      toPlanPatchInput(values, plan),
                  )
                : await api.plansPost(toPlanPostInput(values));
            form.reset(planFormValues(res.data));
            onSaved(res.data);
        } catch (err) {
            logger.debug('failed to save a plan', describeError(err));
            if (plan && isSaaSManagedError(err)) {
                await refresh(plan);
                return;
            }
            const handled = setServiceErrors(form, err, {
                conflict: {
                    field: 'name',
                    message: __('A plan with this name already exists.'),
                },
                // The caps are `limits` on the server.
                fields: { limits: 'setting_limits' },
            });
            if (!handled) {
                form.setError('root', {
                    message: plan
                        ? __('Failed to save changes.')
                        : __('Failed to create plan.'),
                });
            }
        }
    };

    const remove = async () => {
        if (!plan) return;
        setDeleting(false);
        try {
            await api.plansIdDelete(plan.id);
            onDeleted(plan.id);
        } catch (err) {
            getLogger(
                '@busypeople/app/pages/admin/plans/inspector:remove',
            ).debug('failed to delete a plan', describeError(err));
            if (isSaaSManagedError(err)) {
                await refresh(plan);
                return;
            }
            form.setError('root', {
                message:
                    getServiceError(err)?.message ??
                    __('The plan could not be deleted.'),
            });
        }
    };

    return (
        <div
            className={cn('flex', 'flex-col', 'gap-5', 'p-5')}
            data-slot="plan-inspector"
        >
            <div className={cn('flex', 'flex-col', 'gap-1')}>
                <span className={cn('text-muted-foreground', 'text-xs')}>
                    {__('Plan')}
                </span>
                <h2
                    className={cn(
                        'flex',
                        'flex-wrap',
                        'font-semibold',
                        'gap-2',
                        'items-center',
                        'text-lg',
                        'tracking-tight',
                    )}
                >
                    {plan ? (
                        <Highlight query={highlight} text={plan.name} />
                    ) : (
                        __('New plan')
                    )}
                    {managed && <ManagedBadge />}
                </h2>
                <p className={cn('text-muted-foreground', 'text-sm')}>
                    {__(
                        'Assigned to workspaces by instance admins. A workspace without a plan has no limits.',
                    )}
                </p>
            </div>

            {managed && <ManagedNotice kind="plan" />}

            <PlanForm
                actions={
                    plan && (
                        <Button
                            className={cn('ml-auto', 'text-destructive')}
                            type="button"
                            variant="ghost"
                            onClick={() => setDeleting(true)}
                        >
                            <Trash2 className={cn('size-4')} />
                            {__('Delete')}
                        </Button>
                    )
                }
                features={features}
                form={form}
                limits={limits}
                readOnly={managed}
                submitLabel={plan ? __('Save') : __('Create')}
                submittingLabel={plan ? __('Saving...') : __('Creating...')}
                onSubmit={onSubmit}
            />

            {plan && (
                <dl
                    className={cn(
                        'border',
                        'gap-x-4',
                        'gap-y-2',
                        'grid',
                        'grid-cols-[auto_minmax(0,1fr)]',
                        'px-4',
                        'py-3',
                        'rounded-lg',
                        'text-sm',
                    )}
                >
                    <dt className={cn('text-muted-foreground')}>
                        {__('Workspaces on it')}
                    </dt>
                    <dd className={cn('tabular-nums')}>
                        {plan.workspaces.toLocaleString(locale.luxonCode)}
                    </dd>
                    <dt className={cn('text-muted-foreground')}>
                        {__('Created')}
                    </dt>
                    <dd>
                        {formatDateTimeLocalized(
                            plan.created_at,
                            locale,
                            DATETIME_FULL,
                        )}
                    </dd>
                    <dt className={cn('text-muted-foreground')}>
                        {__('Changed')}
                    </dt>
                    <dd>
                        {formatDateTimeLocalized(
                            plan.updated_at,
                            locale,
                            DATETIME_FULL,
                        )}
                    </dd>
                </dl>
            )}

            <AlertDialog open={deleting} onOpenChange={setDeleting}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>
                            {__('Delete “%s”?', plan?.name ?? '')}
                        </AlertDialogTitle>
                        <AlertDialogDescription>
                            {plan?.workspaces
                                ? __n(
                                      '%s workspace is on this plan. It will have no plan: every feature, and no limits. This can’t be undone.',
                                      '%s workspaces are on this plan. They will have no plan: every feature, and no limits. This can’t be undone.',
                                      plan.workspaces,
                                      plan.workspaces.toLocaleString(
                                          locale.luxonCode,
                                      ),
                                  )
                                : __('This can’t be undone.')}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>{__('Cancel')}</AlertDialogCancel>
                        <AlertDialogAction
                            className={cn('bg-destructive', 'text-white')}
                            onClick={() => void remove()}
                        >
                            {__('Delete')}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
}
