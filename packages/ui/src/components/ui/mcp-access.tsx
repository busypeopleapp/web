import type { ReactNode } from 'react';

import { mcpServerURL } from '@busypeople/lib/mcp/access';
import {
    Alert,
    AlertDescription,
    AlertTitle,
} from '@busypeople/ui/components/alert';
import { CopyField } from '@busypeople/ui/components/copy-field';
import useAPI from '@busypeople/ui/hooks/api/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

import { Bot } from 'lucide-react';

interface IMCPAccessProps {
    /** Who reads it: admins are told to turn it on, members whom to ask. */
    admin: boolean;
    /**
     * Whether the workspace's plan includes MCP. Without: why, and nothing
     * to turn on.
     *
     * @defaultValue true
     */
    available?: boolean;
    className?: string;
    /** Whether the workspace's admins turned MCP on (`mcp.enabled`). */
    enabled: boolean;
    /** For admins, while it's off: a link to the setting, when elsewhere. */
    settingsLink?: ReactNode;
}

/**
 * How to connect an AI app to this workspace (MCP): the steps, and its URL
 * to copy. Not in the plan: says so. Off: admins are told to turn it on,
 * members to ask an admin.
 */
function MCPAccess({
    admin,
    available = true,
    className,
    enabled,
    settingsLink,
}: IMCPAccessProps) {
    const { __ } = useI18N();
    const { serverURL } = useAPI();
    const { workspace } = useWorkspace();

    if (!available) {
        return (
            <Alert className={className} data-slot="mcp-access">
                <Bot />
                <AlertTitle>{__('AI assistants (MCP)')}</AlertTitle>
                <AlertDescription>
                    {__(
                        'This workspace’s plan doesn’t include AI assistants (MCP).',
                    )}
                </AlertDescription>
            </Alert>
        );
    }

    if (!enabled) {
        return (
            <Alert className={className} data-slot="mcp-access">
                <Bot />
                <AlertTitle>{__('AI assistants (MCP)')}</AlertTitle>
                <AlertDescription>
                    <p>
                        {admin
                            ? __(
                                  'Turn on “AI assistants (MCP)” to let members connect AI apps (Claude, ChatGPT, Cursor…) to this workspace.',
                              )
                            : __(
                                  'AI assistants aren’t turned on in this workspace. Ask a workspace admin to enable them.',
                              )}
                    </p>
                    {admin && settingsLink}
                </AlertDescription>
            </Alert>
        );
    }

    return (
        <div
            className={cn(
                'bg-card',
                'border',
                'flex',
                'flex-col',
                'gap-3',
                'p-4',
                'rounded-lg',

                className,
            )}
            data-slot="mcp-access"
        >
            <div className={cn('flex', 'gap-2', 'items-center')}>
                <Bot className={cn('size-4', 'text-muted-foreground')} />
                <h3 className={cn('font-medium', 'text-sm')}>
                    {__('AI assistants (MCP)')}
                </h3>
            </div>
            <ol
                className={cn(
                    'list-decimal',
                    'list-inside',
                    'space-y-1',
                    'text-muted-foreground',
                    'text-sm',
                )}
            >
                <li>
                    {__(
                        'In your AI app (Claude, ChatGPT, Cursor…), add a custom connector or MCP server.',
                    )}
                </li>
                <li>{__('Paste this URL.')}</li>
                <li>
                    {__(
                        'Approve the app on the page BusyPeople opens: you choose what it may do.',
                    )}
                </li>
            </ol>
            <CopyField
                label={__('MCP server URL')}
                slot="mcp-url"
                value={workspace ? mcpServerURL(serverURL, workspace.slug) : ''}
            />
        </div>
    );
}

export { MCPAccess, type IMCPAccessProps };
