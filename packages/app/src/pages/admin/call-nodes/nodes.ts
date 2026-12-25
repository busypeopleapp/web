import type {
    CallnodesKeyOutput,
    CallnodesNodeOutput,
} from '@busypeople/server/client/api';

/** A TURN node just drained stays in use this long, even with no relay. */
const DRAIN_GRACE_MS = 60_000;

/** The kinds of nodes: media (SFU) or relays (TURN). */
export type CallNodeKind = 'sfu' | 'turn';

/** A node takes what it's made for: it is active and up. */
function inService(node: CallnodesNodeOutput): boolean {
    return node.state === 'active' && node.health === 'up';
}

/**
 * Whether no other node would do the work of this one: no other SFU takes
 * new calls, or no other TURN node is active and up.
 */
export function isLastInService(
    nodes: CallnodesNodeOutput[],
    node: Pick<CallnodesNodeOutput, 'id' | 'kind'>,
): boolean {
    return !nodes.some(
        (n) =>
            n.id !== node.id &&
            n.kind === node.kind &&
            (n.kind === 'sfu' ? !!n.accepts_calls : inService(n)),
    );
}

/** The embedded SFU takes every new call: no standalone SFU is used. */
export function embeddedTakesCalls(nodes: CallnodesNodeOutput[]): boolean {
    return nodes.some((n) => n.embedded && n.accepts_calls);
}

/**
 * The nodes that go on with a key after it is dropped, until they are back:
 * those of its kind the API can't reach.
 */
export function unreachableFor(
    nodes: CallnodesNodeOutput[],
    key: Pick<CallnodesKeyOutput, 'kind'>,
): CallnodesNodeOutput[] {
    const kind = key.kind === 'room' ? 'sfu' : 'turn';
    return nodes.filter((n) => n.kind === kind && n.health === 'down');
}

/**
 * When a TURN node drained less than a minute ago can be out of use, if its
 * relays don't explain that it still is; null otherwise.
 */
export function drainGraceEnd(node: CallnodesNodeOutput): Date | null {
    if (
        node.kind !== 'turn' ||
        node.state !== 'draining' ||
        !node.in_use ||
        node.relays
    ) {
        return null;
    }
    return new Date(Date.parse(node.state_changed_at) + DRAIN_GRACE_MS);
}

/** Where a node is on the way out. */
export type RemovalStep = 'delete' | 'drain' | 'wait';

/**
 * The next step to remove a node: drain it, wait for its calls or relays to
 * end, then stop its process and delete it. One that isn't connected and
 * carries nothing gets nothing new: it needs no draining.
 */
export function removalStep(node: CallnodesNodeOutput): RemovalStep {
    if (node.state !== 'draining' && (node.in_use || node.health === 'up')) {
        return 'drain';
    }
    return node.in_use ? 'wait' : 'delete';
}

/** The variables to set on a node's host, one a line. */
export function hostVariables(
    kind: string,
    controlUrl: string,
    key: string,
): string {
    const prefix = kind === 'turn' ? 'TURN' : 'SFU';
    return `${prefix}_CONTROL_URL=${controlUrl}\n${prefix}_CONTROL_KEY=${key}`;
}
