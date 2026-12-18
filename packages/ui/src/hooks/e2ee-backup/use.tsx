import React from 'react';

import BackupContext from '@busypeople/ui/hooks/e2ee-backup/context';

/** The user's key backup: see {@link BackupContext}. */
const useBackup = () => React.useContext(BackupContext);
export default useBackup;
