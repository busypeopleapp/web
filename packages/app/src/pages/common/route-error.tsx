import React from 'react';
import { isRouteErrorResponse, useLocation, useRouteError } from 'react-router';

import usePlatform from '@busypeople/app/platform/use';
import { Button } from '@busypeople/ui/components/button';
import {
    Card,
    CardDescription,
    CardFooter,
    CardHeader,
    CardTitle,
} from '@busypeople/ui/components/card';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import { cn } from '@busypeople/ui/lib/utils';

/**
 * Route error boundary: logs what a route threw and offers a reload.
 *
 * Error responses (a loader or action that threw a `Response`) are logged at
 * `warn`, anything else (a render crash, a failed lazy import) at `error`.
 */
const RouteError = () => {
    const error = useRouteError();
    const { pathname } = useLocation();
    const { reload } = usePlatform();
    const { __ } = useI18N();
    const { getLogger } = useLogger();

    React.useEffect(() => {
        const logger = getLogger('@busypeople/app/pages/common/route-error');
        if (isRouteErrorResponse(error)) {
            logger.warn('route error response', {
                status: error.status,
                statusText: error.statusText,
            });
            return;
        }
        logger.error('route crashed', {
            message: error instanceof Error ? error.message : String(error),
            path: pathname,
            stack: error instanceof Error ? error.stack : undefined,
        });
    }, [error, getLogger, pathname]);

    return (
        <div
            className={cn(
                'flex',
                'items-center',
                'justify-center',
                'min-h-svh',
                'p-4',
            )}
        >
            <Card className={cn('max-w-xl', 'w-full')}>
                <CardHeader>
                    <CardTitle>{__('Something went wrong')}</CardTitle>
                    <CardDescription>
                        {__(
                            'An unexpected error occurred while displaying this page.',
                        )}
                    </CardDescription>
                </CardHeader>
                <CardFooter>
                    <Button onClick={() => reload()}>
                        {__('Reload the page')}
                    </Button>
                </CardFooter>
            </Card>
        </div>
    );
};

export default RouteError;
