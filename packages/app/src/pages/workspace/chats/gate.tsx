import type * as React from 'react';

import { Alert, AlertDescription } from '@busypeople/ui/components/alert';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useWorkspaceSettings from '@busypeople/ui/hooks/workspace-settings/use';

/**
 * A chat page, or, once the settings say chats are off (the setting, or
 * the plan), a notice instead: nothing asks the chats routes, which would
 * refuse.
 */
export function ChatsGate({ children }: { children: React.ReactNode }) {
    const { __ } = useI18N();
    const { chats, ready } = useWorkspaceSettings();
    if (ready && !chats.enabled) {
        return (
            <Alert>
                <AlertDescription>
                    {__('Chats are turned off in this workspace.')}
                </AlertDescription>
            </Alert>
        );
    }
    return children;
}
