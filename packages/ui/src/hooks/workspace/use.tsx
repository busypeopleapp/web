import React from 'react';

import WorkspaceContext from '@busypeople/ui/hooks/workspace/context';

const useWorkspace = () => React.useContext(WorkspaceContext);
export default useWorkspace;
