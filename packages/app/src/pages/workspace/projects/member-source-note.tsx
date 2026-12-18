import { Link } from 'react-router';

import { groupPath } from '@busypeople/app/pages/workspace/project-groups/group-context';
import {
    type IProjectMemberSources,
    rightFromGroup,
} from '@busypeople/lib/projects/groups';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

import { FolderTree } from 'lucide-react';

/**
 * Where a project member's right comes from, when their project's group
 * gives it: "Member through the group Clients", the group a link (by its
 * id: the group route finds it). Nothing when the project's own list gives
 * every right they have.
 */
export function MemberSourceNote({
    member,
}: {
    member: IProjectMemberSources;
}) {
    const { __ } = useI18N();
    const from = rightFromGroup(member);
    if (!from) return null;
    const text =
        from.right === 'admin'
            ? from.alsoOwn
                ? __('Admin here and through the group')
                : __('Admin through the group')
            : from.alsoOwn
              ? __('Member here and through the group')
              : __('Member through the group');
    return (
        <span
            className={cn(
                'flex',
                'flex-wrap',
                'gap-1',
                'items-center',
                'text-muted-foreground',
                'text-xs',
            )}
            data-slot="member-source-note"
        >
            <FolderTree className={cn('shrink-0', 'size-3.5')} />
            {text}
            <Link
                className={cn('font-medium', 'hover:underline')}
                to={groupPath(from.group.id, 'members')}
            >
                {from.group.name}
            </Link>
        </span>
    );
}
