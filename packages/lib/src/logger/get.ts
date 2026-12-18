import { isNullOrUndefined } from '@busypeople/lib/assertions/empty';

import { Logger } from 'tslog';
import type { IMeta } from 'tslog';

const LOG_STYLES: Record<string, string> = {
    DEBUG: 'color: gray',
    ERROR: 'color: red; font-weight: bold',
    FATAL: 'color: red; font-weight: bold; text-decoration: underline',
    INFO: 'color: dodgerblue',
    TRACE: 'color: gray; font-style: italic',
    WARN: 'color: orange',
};

function collapsedTransport(logObj: Record<string | number, unknown>) {
    const meta = logObj._logMeta as IMeta;
    const args: unknown[] = [];
    for (let i = 0; i in logObj; i++) args.push(logObj[i]);

    const name = [...(meta.parentNames ?? []), meta.name]
        .filter(Boolean)
        .join(' > ');

    const level = meta.logLevelName.toUpperCase();
    const style = LOG_STYLES[level] ?? '';
    const header = `%c${level}%c ${name}`;

    const [first, ...rest] = args;

    if (rest.length > 0) {
        // eslint-disable-next-line no-console
        console.groupCollapsed(header, style, '', first);
        for (const arg of rest) {
            // eslint-disable-next-line no-console
            console.log(arg);
        }
        // eslint-disable-next-line no-console
        console.groupEnd();
    } else {
        // eslint-disable-next-line no-console
        console.log(header, style, '', first);
    }
}

/**
 * Sugar function that returns a named logger or a nop logger for an optional logger.
 *
 * @param name      - Logger name.
 * @param logger    - Optional.
 */
export function getLogger(
    name: string,
    logger?: Logger<unknown>,
): Logger<unknown> {
    const instance = isNullOrUndefined(logger)
        ? new Logger({ type: 'hidden' })
        : logger;

    return instance.getSubLogger({
        attachedTransports: [collapsedTransport],
        name,
        type: 'hidden',
    });
}
