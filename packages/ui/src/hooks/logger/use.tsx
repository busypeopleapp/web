import React from 'react';

import LoggerContext from '@busypeople/ui/hooks/logger/context';

const useLogger = () => React.useContext(LoggerContext);
export default useLogger;
