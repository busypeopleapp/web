import type { ILoggerContextValue } from '@busypeople/ui/hooks/logger/context';

import { Logger } from 'tslog';

export default {
    getLogger: (_: string) => new Logger({ type: 'hidden' }),
    logger: new Logger({ type: 'hidden' }),
} as ILoggerContextValue;
