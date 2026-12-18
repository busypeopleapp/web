import { cn } from '@busypeople/ui/lib/utils';

import { Star } from 'lucide-react';

/** The star of a favorite project: filled. */
export const StarredIcon = ({ className }: { className?: string }) => (
    <Star
        aria-hidden
        className={cn('fill-amber-400', 'text-amber-400', className)}
    />
);
