/**
 * The scopes of the resources the app knows (what an app can reach through
 * OAuth), the base one first: an approval always includes it.
 */
const RESOURCE_SCOPES: Readonly<Record<string, readonly string[]>> = {
    mcp: ['mcp:read', 'mcp:write', 'mcp:invite'],
};

/**
 * The scope some scopes only work with: inviting people from outside the
 * workspace is done on an event the app writes.
 */
const NEEDED_SCOPES: Readonly<Record<string, string>> = {
    'mcp:invite': 'mcp:write',
};

/**
 * The scope an approval always includes: the resource's base scope, or the
 * first one asked for when the resource is unknown here.
 */
export function baseScope(
    resource: string,
    requested: readonly string[],
): string | undefined {
    return RESOURCE_SCOPES[resource]?.[0] ?? requested[0];
}

/** Whether a scope can't be given, for want of the one it needs. */
export function isScopeBlocked(
    scope: string,
    approved: readonly string[],
): boolean {
    const needed = NEEDED_SCOPES[scope];
    return needed !== undefined && !approved.includes(needed);
}

/**
 * The scopes to approve: those asked for that were chosen, and the base
 * one always, in the order asked. Never one that wasn't asked for, nor one
 * without the scope it needs.
 */
export function approvedScopes(
    requested: readonly string[],
    chosen: readonly string[],
    base: string | undefined,
): string[] {
    const kept = requested.filter((s) => s === base || chosen.includes(s));
    return kept.filter((s) => !isScopeBlocked(s, kept));
}

/**
 * Whether an approval lets the app act, not only read: any scope beyond the
 * base one (`mcp:write` for MCP). The consent page then shows a two-way link.
 */
export function grantsWrite(
    approved: readonly string[],
    base: string | undefined,
): boolean {
    return approved.some((s) => s !== base);
}
