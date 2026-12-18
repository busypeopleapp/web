import { Link } from 'react-router';

import { groupPath } from '@busypeople/app/pages/workspace/project-groups/group-context';
import type { IProjectGroupRef } from '@busypeople/lib/projects/groups';
import { Badge } from '@busypeople/ui/components/badge';
import { Icon } from '@busypeople/ui/components/icon';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

import { Folders } from 'lucide-react';

/**
 * The group a project is in, with the group's icon: a link to the group
 * when the user sees it, its name only for a private group they don't.
 */
export function ProjectGroupBadge({ group }: { group: IProjectGroupRef }) {
    const { __ } = useI18N();
    const content = (
        <>
            <Icon
                aria-hidden
                className={cn('size-3.5')}
                default={Folders}
                lucide={group.lucide_icon ?? undefined}
            />
            {group.name}
        </>
    );
    return (
        <Badge
            asChild={group.visible && !!group.slug}
            className={cn('gap-1')}
            data-slot="project-group-badge"
            title={__('Project group')}
            variant="outline"
        >
            {group.visible && group.slug ? (
                <Link to={groupPath(group.slug)}>{content}</Link>
            ) : (
                <span>{content}</span>
            )}
        </Badge>
    );
}
