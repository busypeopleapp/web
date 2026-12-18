import { useCallback } from 'react';

import useI18N from '@busypeople/ui/hooks/i18n/use';

/**
 * Names what an app reaches through OAuth (a grant's or a request's
 * `resource`): "MCP server" for `mcp`, the raw name for one not known here.
 */
export default function useOAuthResourceName(): (resource: string) => string {
    const { __ } = useI18N();
    return useCallback(
        (resource: string) =>
            resource === 'mcp' ? __('MCP server') : resource,
        [__],
    );
}
