import { Card, CardContent } from '@busypeople/ui/components/card';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

/** A guest's page, while its link is read. */
export function GuestLoading() {
    const { __ } = useI18N();
    return (
        <Card aria-busy aria-label={__('Loading')} role="status">
            <CardContent className={cn('flex', 'flex-col', 'gap-3')}>
                <Skeleton className={cn('h-8', 'w-2/3')} />
                <Skeleton className={cn('h-40', 'w-full')} />
            </CardContent>
        </Card>
    );
}
