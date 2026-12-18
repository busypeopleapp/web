import { getServiceError } from '@busypeople/lib/error/service.error';
import {
    type IntegrationsIntegrationOutput,
    ResterrorsErrorTypeEnum,
} from '@busypeople/server/client/api';
import { zIntegrationsPreviewInput } from '@busypeople/server/zod/zod.gen';

import type * as z from 'zod';

/**
 * The add dialog's first step: the manifest's URL, required (the server
 * requires it, its schema doesn't say so).
 */
export const addSchema = zIntegrationsPreviewInput
    .pick({ manifest_url: true })
    .extend({
        manifest_url: zIntegrationsPreviewInput.shape.manifest_url
            .trim()
            .min(1),
    });

export type AddValues = z.infer<typeof addSchema>;

export const ADD_DEFAULTS: AddValues = { manifest_url: '' };

/** The add request: the URL, trimmed. */
export function toPreviewInput(values: AddValues): AddValues {
    return { manifest_url: values.manifest_url.trim() };
}

/** A switch that turns integrations off. */
export type Switch = 'instance' | 'plan' | 'workspace';

const SWITCHES: readonly Switch[] = ['instance', 'plan', 'workspace'];

/** A value from the server that names a switch, or `null`. */
export function asSwitch(value: null | string | undefined): null | Switch {
    return SWITCHES.find((s) => s === value) ?? null;
}

/**
 * The switch named by a `403 IntegrationsOff`, `null` for another error
 * (or one that names none).
 */
export function offSwitch(err: unknown): null | Switch {
    const error = getServiceError(err);
    if (error?.type !== ResterrorsErrorTypeEnum.IntegrationsOff) return null;
    for (const detail of error.details ?? []) {
        const found = SWITCHES.find((s) => detail.toLowerCase().includes(s));
        if (found) return found;
    }
    return null;
}

/** The problems of a `422 InvalidManifest`, as the server words them. */
export function manifestProblems(err: unknown): null | string[] {
    const error = getServiceError(err);
    if (error?.type !== ResterrorsErrorTypeEnum.InvalidManifest) return null;
    return error.details?.length ? error.details : [error.message];
}

/** Webhook health needs a look: failing, or paused. */
export function webhookTrouble(
    integration: Pick<IntegrationsIntegrationOutput, 'state' | 'webhook'>,
): boolean {
    return (
        integration.state === 'webhooks_paused' ||
        integration.webhook?.state === 'paused' ||
        !!integration.webhook?.failing_since
    );
}

/** The scopes and events of an update, the added ones first. */
export function sortAdded(all: string[], added: string[]): string[] {
    const isAdded = new Set(added);
    return [
        ...all.filter((s) => isAdded.has(s)),
        ...all.filter((s) => !isAdded.has(s)),
    ];
}
