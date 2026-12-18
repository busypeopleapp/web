import {
    formatQuota,
    type QuotaUnit,
    quotaLevel,
} from '@busypeople/app/pages/workspace/settings/format';
import type { WorkspacesWorkspacePlanOutput } from '@busypeople/server/client/api';
import { Badge } from '@busypeople/ui/components/badge';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

import { Check, CreditCard, Minus } from 'lucide-react';

type Quota = WorkspacesWorkspacePlanOutput['quotas'][number];

/** A quota: its use, out of its limit as a gauge when it has one. */
function QuotaRow({ quota }: { quota: Quota }) {
    const { __, locale } = useI18N();
    const unit = quota.unit as QuotaUnit;
    const amount = (n: number) => formatQuota(unit, n, locale.luxonCode);
    const level = quotaLevel(quota.used, quota.limit);
    // A per-call limit: nothing used, a ceiling.
    const text =
        quota.used === null
            ? quota.limit === null
                ? __('No limit')
                : __('Up to %s', amount(quota.limit))
            : quota.limit === null
              ? amount(quota.used)
              : __('%s of %s', amount(quota.used), amount(quota.limit));
    const share =
        quota.used !== null && quota.limit
            ? Math.min(1, quota.used / quota.limit)
            : null;
    return (
        <div className={cn('flex', 'flex-col', 'gap-1.5')} data-slot="quota">
            <div
                className={cn(
                    'flex',
                    'gap-3',
                    'items-baseline',
                    'justify-between',
                    'text-sm',
                )}
            >
                <span>{quota.title}</span>
                <span
                    className={cn(
                        'tabular-nums',

                        level === 'full'
                            ? 'text-destructive'
                            : level === 'near'
                              ? 'text-warning'
                              : 'text-muted-foreground',
                    )}
                >
                    {text}
                </span>
            </div>
            {share !== null && (
                <div
                    aria-label={quota.title}
                    aria-valuemax={quota.limit ?? undefined}
                    aria-valuemin={0}
                    aria-valuenow={quota.used ?? undefined}
                    className={cn(
                        'bg-muted',
                        'h-1.5',
                        'overflow-hidden',
                        'rounded-full',
                    )}
                    role="meter"
                >
                    <div
                        className={cn(
                            'h-full',
                            'rounded-full',

                            level === 'full'
                                ? 'bg-destructive'
                                : level === 'near'
                                  ? 'bg-warning'
                                  : 'bg-primary',
                        )}
                        style={{ width: `${Math.round(share * 100)}%` }}
                    />
                </div>
            )}
        </div>
    );
}

/**
 * The workspace's plan, for its admins: its name and description, the
 * features it includes and leaves out, and how much of each quota is used.
 * Without a plan: no restrictions, the use alone.
 */
export function PlanCard({ plan }: { plan: WorkspacesWorkspacePlanOutput }) {
    const { __ } = useI18N();
    const missing = plan.features.filter((f) => !f.included);
    return (
        <section
            className={cn(
                'bg-card',
                'border',
                'flex',
                'flex-col',
                'gap-5',
                'p-5',
                'rounded-xl',
            )}
            data-slot="workspace-plan"
        >
            <header className={cn('flex', 'gap-3', 'items-start')}>
                <CreditCard className={cn('mt-0.5', 'shrink-0', 'size-5')} />
                <div className={cn('flex', 'flex-col', 'gap-0.5', 'min-w-0')}>
                    <h2 className={cn('font-semibold')}>
                        {plan.plan
                            ? __('Plan: %s', plan.plan.name)
                            : __('No plan restrictions')}
                    </h2>
                    <p className={cn('text-muted-foreground', 'text-sm')}>
                        {plan.plan
                            ? (plan.plan.description ??
                              __('What this workspace can use, and how much.'))
                            : __(
                                  'Every feature is included, with no limits. Here is what the workspace uses.',
                              )}
                    </p>
                </div>
            </header>

            {plan.plan && plan.features.length > 0 && (
                <div className={cn('flex', 'flex-wrap', 'gap-2')}>
                    {plan.features.map((feature) => (
                        <Badge
                            className={cn(
                                !feature.included && 'text-muted-foreground',
                            )}
                            key={feature.key}
                            title={feature.description}
                            variant={feature.included ? 'secondary' : 'outline'}
                        >
                            {feature.included ? (
                                <Check className={cn('size-3')} />
                            ) : (
                                <Minus className={cn('size-3')} />
                            )}
                            {feature.title}
                        </Badge>
                    ))}
                </div>
            )}
            {missing.length > 0 && (
                <p className={cn('text-muted-foreground', 'text-sm')}>
                    {__(
                        'Not included in your plan: %s. Ask your instance administrators to change it.',
                        missing.map((f) => f.title).join(', '),
                    )}
                </p>
            )}

            {plan.quotas.length > 0 && (
                <div
                    className={cn(
                        'gap-x-8',
                        'gap-y-4',
                        'grid',
                        'md:grid-cols-2',
                        'xl:grid-cols-3',
                    )}
                >
                    {plan.quotas.map((quota) => (
                        <QuotaRow key={quota.key} quota={quota} />
                    ))}
                </div>
            )}
        </section>
    );
}
