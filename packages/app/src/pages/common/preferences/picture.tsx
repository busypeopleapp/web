import * as React from 'react';

import { PreferencesSection } from '@busypeople/app/pages/common/preferences/section';
import { useMemberPicture } from '@busypeople/app/pages/workspace/members/use-member-picture';
import type { WorkspacesWorkspaceMemberOutputPicture } from '@busypeople/server/client/api';
import { MemberPicture } from '@busypeople/ui/components/member-picture';
import { PicturePicker } from '@busypeople/ui/components/picture-picker';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAuth from '@busypeople/ui/hooks/auth/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import {
    memberAvatarName,
    useMember,
} from '@busypeople/ui/hooks/members/use-member';
import useWorkspaceSettings from '@busypeople/ui/hooks/workspace-settings/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

import { toast } from 'sonner';

type Picture = null | WorkspacesWorkspaceMemberOutputPicture;

/**
 * The member's profile picture in this workspace: picked or taken with the
 * camera, framed, and removed. With pictures turned off in the workspace,
 * one kept from before can only be removed.
 */
export function PictureSection() {
    const { __ } = useI18N();
    const { workspaces: api } = useAPI();
    const { workspace } = useWorkspace();
    const { user } = useAuth();
    const { memberPictures } = useWorkspaceSettings();
    const { member } = useMember(api, workspace?.id ?? '', user?.id ?? '');
    const actions = useMemberPicture('me');
    // Changed here: shown at once, before the member update comes back.
    const [changed, setChanged] = React.useState<{ picture: Picture } | null>(
        null,
    );
    const picture = changed ? changed.picture : (member?.picture ?? null);

    return (
        <PreferencesSection
            description={__(
                'How the others see you in this workspace, next to your name.',
            )}
            id="picture"
            title={__('Your picture')}
        >
            {!member ? (
                <Skeleton className={cn('h-20', 'w-full')} />
            ) : (
                <div className={cn('flex', 'gap-4', 'items-start')}>
                    <MemberPicture
                        className={cn('size-20', 'text-2xl')}
                        colorKey={member.user_id}
                        name={memberAvatarName(member)}
                        picture={picture}
                        width={80}
                    />
                    <div
                        className={cn(
                            'flex',
                            'flex-1',
                            'flex-col',
                            'gap-2',
                            'min-w-0',
                        )}
                    >
                        {!memberPictures && (
                            <p
                                className={cn(
                                    'text-muted-foreground',
                                    'text-sm',
                                )}
                            >
                                {__(
                                    'Pictures are turned off in this workspace: everyone shows with their initials.',
                                )}
                            </p>
                        )}
                        <PicturePicker
                            canUpload={memberPictures}
                            dropZone
                            hasPicture={!!picture}
                            title={__('Your picture')}
                            onRemove={async () => {
                                try {
                                    await actions.remove();
                                    setChanged({ picture: null });
                                    toast.success(
                                        __('Your picture was removed.'),
                                    );
                                } catch (err) {
                                    toast.error((err as Error).message);
                                }
                            }}
                            onSave={async (blob) => {
                                const saved = await actions.save(blob);
                                setChanged({ picture: saved.picture });
                                toast.success(__('Your picture was saved.'));
                            }}
                        />
                    </div>
                </div>
            )}
        </PreferencesSection>
    );
}
