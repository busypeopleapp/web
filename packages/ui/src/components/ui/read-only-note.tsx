import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

import { Eye } from 'lucide-react';

interface IReadOnlyNoteProps {
    className?: string;
}

/**
 * Stands in for what writes (a message composer, a comment box…) in a
 * read-only workspace: one quiet line saying why there is nothing to type
 * in.
 *
 * @param className - Extra classes, to fit the place it replaces.
 */
function ReadOnlyNote({ className }: IReadOnlyNoteProps) {
    const { __ } = useI18N();
    return (
        <p
            className={cn(
                'flex',
                'gap-2',
                'items-center',
                'justify-center',
                'px-3',
                'py-2',
                'text-muted-foreground',
                'text-sm',

                className,
            )}
            data-slot="read-only-note"
        >
            <Eye aria-hidden className={cn('shrink-0', 'size-4')} />
            {__('This workspace is read-only.')}
        </p>
    );
}

export { ReadOnlyNote };
