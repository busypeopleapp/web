import { useCallback } from 'react';

import type { DocumentStatus } from '@busypeople/lib/documents/properties';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

/** A status's pill: a tint, from gray (a draft) to green (published). */
export const STATUS_TONES: Record<DocumentStatus, string> = {
    archived: cn('bg-muted', 'text-muted-foreground'),
    draft: cn('bg-gray-500/15', 'dark:text-gray-300', 'text-gray-700'),
    in_progress: cn('bg-blue-500/15', 'dark:text-blue-300', 'text-blue-700'),
    in_review: cn('bg-amber-500/20', 'dark:text-amber-300', 'text-amber-800'),
    published: cn('bg-green-500/15', 'dark:text-green-300', 'text-green-700'),
};

/** A status's name. */
export function useStatusLabel() {
    const { __p } = useI18N();
    return useCallback(
        (status: DocumentStatus): string => {
            switch (status) {
                case 'archived':
                    return __p('document-status', 'Archived');
                case 'draft':
                    return __p('document-status', 'Draft');
                case 'in_progress':
                    return __p('document-status', 'In progress');
                case 'in_review':
                    return __p('document-status', 'In review');
                case 'published':
                    return __p('document-status', 'Published');
            }
        },
        [__p],
    );
}
