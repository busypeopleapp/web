import type {
    PlansPatchInput,
    PlansPostInput,
    PlansPlanOutput,
} from '@busypeople/server/client/api';
import { zPlansPostInput } from '@busypeople/server/zod/zod.gen';

import * as z from 'zod';

/** The limits of a plan, in the order the form shows them. */
const LIMIT_FIELDS = [
    'users',
    'storage',
    'messages',
    'projects',
    'documents',
    'call_hours',
    'call_participants',
] as const;

/** A limit of a plan. */
export type LimitField = (typeof LIMIT_FIELDS)[number];

const GB = 1024 * 1024 * 1024;

/** Storage in GB, to the hundredth. */
const toGB = (bytes: number) => Math.round((bytes / GB) * 100) / 100;

const limit = (field: LimitField) =>
    zPlansPostInput.shape[field].unwrap().unwrap().nullable();

/** A cap on a workspace setting: a whole number, or none (empty). */
const settingLimit = z.number().int().gte(0).nullable();

/**
 * The plan form: the API's rules, storage in GB instead of bytes, and an
 * "unlimited" switch per limit. A limit that isn't unlimited needs a value.
 * Then what the plan includes: its features (keys), and its caps on
 * workspace settings (by key, empty: none), both listed by the server.
 */
export const planFormSchema = z
    .object({
        call_hours: limit('call_hours'),
        call_participants: limit('call_participants'),
        description: z.string().max(2000),
        documents: limit('documents'),
        features: z.array(z.string()),
        messages: limit('messages'),
        name: zPlansPostInput.shape.name,
        projects: limit('projects'),
        setting_limits: z.record(z.string(), settingLimit.optional()),
        storage: z.number().gte(0).nullable(),
        unlimited: z.object({
            call_hours: z.boolean(),
            call_participants: z.boolean(),
            documents: z.boolean(),
            messages: z.boolean(),
            projects: z.boolean(),
            storage: z.boolean(),
            users: z.boolean(),
        }),
        users: limit('users'),
    })
    .superRefine((values, ctx) => {
        for (const field of LIMIT_FIELDS) {
            if (!values.unlimited[field] && values[field] === null) {
                // Reported as a missing value: the error map translates it.
                ctx.addIssue({
                    code: 'invalid_type',
                    expected: 'number',
                    input: undefined,
                    path: [field],
                });
            }
        }
    });

export type PlanFormValues = z.infer<typeof planFormSchema>;

/** The form values of a plan, or of a new one (every limit unlimited). */
export function planFormValues(plan?: PlansPlanOutput): PlanFormValues {
    const value = (field: LimitField): number | null => {
        const v = plan?.[field] ?? null;
        return v !== null && field === 'storage' ? toGB(v) : v;
    };
    const unlimited = (field: LimitField): boolean =>
        plan ? plan[field] === null : true;
    return {
        call_hours: value('call_hours'),
        call_participants: value('call_participants'),
        description: plan?.description ?? '',
        documents: value('documents'),
        features: [...(plan?.features ?? [])],
        messages: value('messages'),
        name: plan?.name ?? '',
        projects: value('projects'),
        setting_limits: { ...(plan?.limits ?? {}) },
        storage: value('storage'),
        unlimited: {
            call_hours: unlimited('call_hours'),
            call_participants: unlimited('call_participants'),
            documents: unlimited('documents'),
            messages: unlimited('messages'),
            projects: unlimited('projects'),
            storage: unlimited('storage'),
            users: unlimited('users'),
        },
        users: value('users'),
    };
}

/** A limit as the API takes it: bytes for storage, null when unlimited. */
function limitValue(values: PlanFormValues, field: LimitField): number | null {
    const v = values[field];
    if (values.unlimited[field] || v === null) {
        return null;
    }
    return field === 'storage' ? Math.round(v * GB) : v;
}

/** The caps set (empty ones left out). */
function settingLimits(values: PlanFormValues): Record<string, number> {
    return Object.fromEntries(
        Object.entries(values.setting_limits).filter(
            (entry): entry is [string, number] => typeof entry[1] === 'number',
        ),
    );
}

/** The create request for the form values. */
export function toPlanPostInput(values: PlanFormValues): PlansPostInput {
    const description = values.description.trim();
    return {
        call_hours: limitValue(values, 'call_hours'),
        call_participants: limitValue(values, 'call_participants'),
        ...(description ? { description } : {}),
        documents: limitValue(values, 'documents'),
        features: [...values.features].sort(),
        limits: settingLimits(values),
        messages: limitValue(values, 'messages'),
        name: values.name,
        projects: limitValue(values, 'projects'),
        storage: limitValue(values, 'storage'),
        users: limitValue(values, 'users'),
    };
}

/**
 * The update request for the form values: only what changed, and -1 to
 * remove a limit. The description is "" to remove it, the features the
 * whole list, the caps key by key (null removes one).
 */
export function toPlanPatchInput(
    values: PlanFormValues,
    plan: PlansPlanOutput,
): PlansPatchInput {
    const patch: PlansPatchInput = {};
    if (values.name !== plan.name) {
        patch.name = values.name;
    }
    for (const field of LIMIT_FIELDS) {
        const next = limitValue(values, field);
        const before = plan[field] ?? null;
        // Storage shown rounded: unchanged while its GB are.
        const same =
            field === 'storage' && next !== null && before !== null
                ? toGB(next) === toGB(before)
                : next === before;
        if (!same) {
            patch[field] = next ?? -1;
        }
    }
    const description = values.description.trim();
    if (description !== (plan.description ?? '')) {
        patch.description = description;
    }
    const features = [...values.features].sort();
    if (features.join('\n') !== [...plan.features].sort().join('\n')) {
        patch.features = features;
    }
    const caps = settingLimits(values);
    const limits: Record<string, null | number> = {};
    for (const key of new Set([
        ...Object.keys(plan.limits),
        ...Object.keys(caps),
    ])) {
        const next = caps[key] ?? null;
        if (next !== (plan.limits[key] ?? null)) limits[key] = next;
    }
    if (Object.keys(limits).length) patch.limits = limits;
    return patch;
}
