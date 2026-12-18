import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

import { MessageSquare } from 'lucide-react';

/** A task's comment count, on its card or row; nothing when it has none. */
export function CommentCount({ count }: { count?: null | number }) {
    const { __n } = useI18N();
    if (!count) return null;
    const label = __n('%d comment', '%d comments', count, count);
    return (
        <span
            aria-label={label}
            className={cn(
                'flex',
                'gap-1',
                'items-center',
                'shrink-0',
                'tabular-nums',
            )}
            data-slot="task-comment-count"
            role="img"
            title={label}
        >
            <MessageSquare aria-hidden className={cn('size-3.5')} />
            {count}
        </span>
    );
}
