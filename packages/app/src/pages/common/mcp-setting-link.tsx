import { RouterLink } from '@busypeople/app/layouts/router-link';
import { MCP_ENABLED_KEY } from '@busypeople/lib/mcp/access';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

/** For admins: the workspace setting turning AI assistants (MCP) on. */
export function MCPSettingLink() {
    const { __ } = useI18N();
    return (
        <RouterLink
            className={cn('font-medium', 'underline', 'underline-offset-4')}
            href={`/workspace/settings?key=${encodeURIComponent(MCP_ENABLED_KEY)}`}
        >
            {__('Open the setting')}
        </RouterLink>
    );
}
