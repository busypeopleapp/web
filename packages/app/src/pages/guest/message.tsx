import type * as React from 'react';

import {
    Card,
    CardDescription,
    CardFooter,
    CardHeader,
    CardTitle,
} from '@busypeople/ui/components/card';

/** A guest's page with nothing to show but why, and what to do about it. */
export function GuestMessage({
    action,
    text,
    title,
}: {
    action?: React.ReactNode;
    text: string;
    title: string;
}) {
    return (
        <Card role="alert">
            <CardHeader>
                <CardTitle>
                    <h1>{title}</h1>
                </CardTitle>
                <CardDescription>{text}</CardDescription>
            </CardHeader>
            {action && <CardFooter>{action}</CardFooter>}
        </Card>
    );
}
