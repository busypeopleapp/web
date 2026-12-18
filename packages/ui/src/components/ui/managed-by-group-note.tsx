import useI18N from '@busypeople/ui/hooks/i18n/use';
import type { LinkComponent } from '@busypeople/ui/layout/dashboard';
import { cn } from '@busypeople/ui/lib/utils';

import { FolderTree } from 'lucide-react';

interface IManagedByGroupNoteProps {
    className?: string;
    /** The group's name. */
    group: string;
    /** Its labels or statuses page; none for a group the user can't open. */
    href?: string;
    /** The app's router link; a plain link by default. */
    linkComponent?: LinkComponent;
}

/**
 * Says a project's label category, or its statuses, belong to its group,
 * read-only in the project: "Managed by the group X", X linking to the
 * group's labels or statuses.
 */
function ManagedByGroupNote({
    className,
    group,
    href,
    linkComponent: Link = 'a',
}: IManagedByGroupNoteProps) {
    const { __ } = useI18N();
    return (
        <span
            className={cn(
                'gap-1',
                'inline-flex',
                'items-center',
                'text-muted-foreground',
                'text-xs',

                className,
            )}
            data-slot="managed-by-group-note"
        >
            <FolderTree aria-hidden className={cn('shrink-0', 'size-3.5')} />
            {__('Managed by the group')}
            {href ? (
                <Link className={cn('font-medium', 'underline')} href={href}>
                    {group}
                </Link>
            ) : (
                <span className={cn('font-medium')}>{group}</span>
            )}
        </span>
    );
}

export { ManagedByGroupNote };
