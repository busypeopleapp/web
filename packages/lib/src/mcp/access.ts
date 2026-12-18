import type { IWorkspaceSetting } from '@busypeople/lib/chats/settings';

/** The workspace setting that lets members connect AI apps (MCP). */
export const MCP_ENABLED_KEY = 'mcp.enabled';

/** The workspace setting that shows which content AI apps wrote. */
const MCP_SHOW_AI_CONTENT_KEY = 'mcp.show_ai_content';

/** Whether a workspace's admins turned MCP on (`mcp.enabled`), off until read. */
export function parseMCPEnabled(list: IWorkspaceSetting[]): boolean {
    const v = list.find((s) => s.key === MCP_ENABLED_KEY)?.value;
    return v?.trim() === 'true';
}

/**
 * Whether the workspace's plan includes MCP: the `available` flag of its
 * `mcp.enabled` setting. No such setting (a server without MCP): no.
 */
export function parseMCPAvailable(
    list: (IWorkspaceSetting & { available?: boolean })[],
): boolean {
    return list.find((s) => s.key === MCP_ENABLED_KEY)?.available ?? false;
}

/**
 * Whether to mark the content AI apps wrote (`mcp.show_ai_content`, on by
 * default): off without the setting, or when the plan leaves MCP out.
 */
export function parseShowAIContent(
    list: (IWorkspaceSetting & { available?: boolean })[],
): boolean {
    const s = list.find((x) => x.key === MCP_SHOW_AI_CONTENT_KEY);
    return !!s && s.available !== false && s.value.trim() === 'true';
}

/**
 * The URL to paste in an AI app to reach a workspace: one per workspace,
 * on the API (`<API_URL>/mcp/<slug>`).
 */
export function mcpServerURL(serverURL: string, workspaceSlug: string): string {
    return `${serverURL.replace(/\/+$/, '')}/mcp/${encodeURIComponent(workspaceSlug)}`;
}
