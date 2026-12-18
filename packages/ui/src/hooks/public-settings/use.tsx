import React from 'react';

import PublicSettingsContext from '@busypeople/ui/hooks/public-settings/context';

/**
 * Returns the current public settings from {@link PublicSettingsContext}.
 */
const usePublicSettings = () => React.useContext(PublicSettingsContext);
export default usePublicSettings;
