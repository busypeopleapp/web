import type {
    CallnodesNodeOutput,
    CallnodesPatchInput,
    CallnodesPostInput,
} from '@busypeople/server/client/api';
import { zCallnodesPostInput } from '@busypeople/server/zod/zod.gen';

import * as z from 'zod';

/** The most addresses a TURN node has. */
const MAX_TURN_URLS = 8;

/** What the form says of a wrong address, translated. */
export interface ICallNodeMessages {
    turnUrls: string;
    url: string;
}

/** A WebSocket address browsers can open: no credentials, no fragment. */
function isSignalingUrl(value: string): boolean {
    if (!/^wss?:\/\//i.test(value) || !URL.canParse(value)) return false;
    const url = new URL(value);
    return !url.username && !url.password && !url.hash;
}

/** The addresses typed, one a line (or with spaces or commas between). */
export function readTurnUrls(text: string): string[] {
    return text.split(/[\s,]+/).filter(Boolean);
}

/**
 * The form of a node: the API's rules. `url` counts for an SFU, `turn_urls`
 * (one a line) for a TURN node. `draining`: created without getting calls.
 */
export function callNodeFormSchema(messages: ICallNodeMessages) {
    return z
        .object({
            capacity: zCallnodesPostInput.shape.capacity.nullable(),
            draining: z.boolean(),
            kind: zCallnodesPostInput.shape.kind,
            name: zCallnodesPostInput.shape.name.or(z.literal('')),
            region: zCallnodesPostInput.shape.region.unwrap(),
            turn_urls: z.string(),
            url: z.string(),
        })
        .superRefine((values, ctx) => {
            // Reported as missing values: the error map translates them.
            const missing = (path: keyof typeof values) =>
                ctx.addIssue({
                    code: 'invalid_type',
                    expected: 'string',
                    input: undefined,
                    path: [path],
                });
            const wrong = (path: keyof typeof values, message: string) =>
                ctx.addIssue({ code: 'custom', message, path: [path] });

            if (!values.name.trim()) missing('name');
            if (values.capacity === null) missing('capacity');
            if (values.kind === 'sfu') {
                const url = values.url.trim();
                if (!url) missing('url');
                else if (!isSignalingUrl(url)) wrong('url', messages.url);
                return;
            }
            const urls = readTurnUrls(values.turn_urls);
            if (!urls.length) missing('turn_urls');
            else if (
                urls.length > MAX_TURN_URLS ||
                !urls.every((url) => /^turns?:[^/]/i.test(url))
            ) {
                wrong('turn_urls', messages.turnUrls);
            }
        });
}

export type CallNodeFormValues = z.infer<ReturnType<typeof callNodeFormSchema>>;

/** The form values of a node, or of a new one. */
export function callNodeFormValues(
    node?: CallnodesNodeOutput,
): CallNodeFormValues {
    return {
        capacity: node?.capacity ?? null,
        draining: false,
        kind: node?.kind === 'turn' ? 'turn' : 'sfu',
        name: node?.name ?? '',
        region: node?.region ?? '',
        // Null for an SFU, whatever the type says.
        turn_urls: (node?.turn_urls ?? []).join('\n'),
        url: node?.url ?? '',
    };
}

/** The create request for the form values: only what its kind has. */
export function toCallNodePostInput(
    values: CallNodeFormValues,
): CallnodesPostInput {
    const input: CallnodesPostInput = {
        capacity: values.capacity ?? 0,
        kind: values.kind,
        name: values.name.trim(),
    };
    if (values.kind === 'sfu') input.url = values.url.trim();
    else input.turn_urls = readTurnUrls(values.turn_urls);
    if (values.region.trim()) input.region = values.region.trim();
    if (values.draining) input.state = 'draining';
    return input;
}

/** Whether the form gives a node other addresses than its own. */
export function changesAddress(
    values: Pick<CallNodeFormValues, 'turn_urls' | 'url'>,
    node: CallnodesNodeOutput,
): boolean {
    if (node.kind === 'sfu') return values.url.trim() !== (node.url ?? '');
    return (
        readTurnUrls(values.turn_urls).join('\n') !==
        (node.turn_urls ?? []).join('\n')
    );
}

/**
 * The update request for the form values: only what changed. An empty region
 * clears it.
 */
export function toCallNodePatchInput(
    values: CallNodeFormValues,
    node: CallnodesNodeOutput,
): CallnodesPatchInput {
    const patch: CallnodesPatchInput = {};
    const name = values.name.trim();
    const region = values.region.trim();
    if (name !== node.name) patch.name = name;
    if (region !== (node.region ?? '')) patch.region = region;
    if (values.capacity !== null && values.capacity !== node.capacity) {
        patch.capacity = values.capacity;
    }
    if (changesAddress(values, node)) {
        if (node.kind === 'sfu') patch.url = values.url.trim();
        else patch.turn_urls = readTurnUrls(values.turn_urls);
    }
    return patch;
}
