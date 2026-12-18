import { describeError } from '@busypeople/lib/error/describe';
import {
    getServiceError,
    getServiceErrorCode,
} from '@busypeople/lib/error/service.error';
import type { WorkspacesWorkspaceMemberOutput } from '@busypeople/server/client/api';
import useAPI from '@busypeople/ui/hooks/api/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';

/**
 * Sets or removes a member's picture: the user's own (`me`), or a member's
 * for a workspace admin. `save` resolves with the member and its new
 * picture; both reject with what to say. Every avatar follows through the
 * member update the server sends.
 */
export function useMemberPicture(target: 'me' | string) {
    const { __ } = useI18N();
    const { workspaces: api } = useAPI();
    const { workspace } = useWorkspace();
    const { getLogger } = useLogger();
    const workspaceId = workspace?.id ?? '';

    /** What to say about a refusal. */
    const why = (err: unknown, fallback: string): Error => {
        getLogger('@busypeople/app/pages/workspace/members:picture').debug(
            'picture refused',
            describeError(err),
        );
        const service = getServiceError(err);
        const code = getServiceErrorCode(err);
        const status = (err as { response?: { status?: number } }).response
            ?.status;
        const message =
            service?.fields?.picture?.[0] ??
            (code === 'PlanQuota'
                ? __('The workspace’s storage is full: ask an admin.')
                : code === 'NoStorage'
                  ? __('This BusyPeople instance has no storage for pictures.')
                  : status === 403
                    ? __('Pictures are turned off in this workspace.')
                    : fallback);
        return new Error(message);
    };

    const save = async (
        picture: Blob,
    ): Promise<WorkspacesWorkspaceMemberOutput> => {
        // The image's bytes as they are, not a form.
        const options = {
            data: picture,
            headers: { 'Content-Type': picture.type || 'image/jpeg' },
        };
        try {
            const res =
                target === 'me'
                    ? await api.workspacesMembersMePicturePut(
                          workspaceId,
                          options,
                      )
                    : await api.workspacesMembersUserIdPicturePut(
                          workspaceId,
                          target,
                          options,
                      );
            return res.data;
        } catch (err) {
            throw why(err, __('The picture could not be saved.'));
        }
    };

    const remove = async (): Promise<void> => {
        try {
            if (target === 'me') {
                await api.workspacesMembersMePictureDelete(workspaceId);
            } else {
                await api.workspacesMembersUserIdPictureDelete(
                    workspaceId,
                    target,
                );
            }
        } catch (err) {
            throw why(err, __('The picture could not be removed.'));
        }
    };

    return { remove, save };
}
