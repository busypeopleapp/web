import React from 'react';

import WorkspaceSettingsContext from '@busypeople/ui/hooks/workspace-settings/context';

/**
 * The current workspace's settings (limits to read instead of
 * hard-coding), from the nearest `WorkspaceSettingsProvider`.
 */
const useWorkspaceSettings = () => React.useContext(WorkspaceSettingsContext);
export default useWorkspaceSettings;
