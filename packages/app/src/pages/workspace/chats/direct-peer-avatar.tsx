import { MemberPicture } from '@busypeople/ui/components/member-picture';
import useAPI from '@busypeople/ui/hooks/api/use';
import {
    memberAvatarName,
    useMember,
} from '@busypeople/ui/hooks/members/use-member';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

import { User } from 'lucide-react';

/**
 * The person a direct chat is with, in place of its icon: their picture,
 * else their initials. A person icon while they load, and for someone
 * unknown or removed from the workspace. Hidden from screen readers: the
 * chat's name says who it is.
 */
export function DirectPeerAvatar({
    className,
    peer,
}: {
    /** The icon's classes (its size), for the person icon. */
    className?: string;
    peer: string;
}) {
    const { workspaces: api } = useAPI();
    const { workspace } = useWorkspace();
    const { member } = useMember(api, workspace?.id ?? '', peer);

    // A removed bot keeps its logo: its chat stays, read-only.
    if (!member || (member.removed && !member.bot)) {
        return <User aria-hidden className={className} />;
    }
    return (
        <MemberPicture
            aria-hidden
            bot={member.bot}
            // A bit larger than an icon, without taking more room.
            className={cn('-m-0.5', 'size-5', 'text-[0.5rem]')}
            colorKey={member.user_id}
            name={memberAvatarName(member)}
            picture={member.picture}
            size="sm"
            title=""
            width={20}
        />
    );
}
