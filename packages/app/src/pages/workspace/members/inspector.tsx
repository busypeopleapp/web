import { useState } from 'react';
import { useForm } from 'react-hook-form';

import {
    AccountBadge,
    ActivationLink,
    AdminBadge,
} from '@busypeople/app/pages/workspace/members/account';
import { MemberNameFields } from '@busypeople/app/pages/workspace/members/name-fields';
import {
    memberNamesOf,
    memberNamesSchema,
    type MemberNamesValues,
    toMemberPatchInput,
} from '@busypeople/app/pages/workspace/members/schema';
import { useMemberPicture } from '@busypeople/app/pages/workspace/members/use-member-picture';
import { useNameRefusal } from '@busypeople/app/pages/workspace/members/use-name-refusal';
import { describeError } from '@busypeople/lib/error/describe';
import {
    getServiceErrorCode,
    getServiceErrorDetail,
} from '@busypeople/lib/error/service.error';
import { setServiceErrors } from '@busypeople/lib/form/set-service-errors';
import { fullName, memberPosition } from '@busypeople/lib/members/names';
import {
    DATE_FULL,
    formatDateTimeLocalized,
} from '@busypeople/lib/time/format';
import {
    ResterrorsErrorTypeEnum,
    type WorkspacesWorkspaceMemberOutput,
} from '@busypeople/server/client/api';
import { Alert, AlertDescription } from '@busypeople/ui/components/alert';
import { Badge } from '@busypeople/ui/components/badge';
import { Button } from '@busypeople/ui/components/button';
import {
    Form,
    FormRootError,
    FormSubmit,
} from '@busypeople/ui/components/form';
import { Highlight } from '@busypeople/ui/components/highlight';
import { MemberPicture } from '@busypeople/ui/components/member-picture';
import { PicturePicker } from '@busypeople/ui/components/picture-picker';
import { ReadOnlyNote } from '@busypeople/ui/components/read-only-note';
import useAPI from '@busypeople/ui/hooks/api/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import { memberAvatarName } from '@busypeople/ui/hooks/members/use-member';
import useWorkspaceSettings from '@busypeople/ui/hooks/workspace-settings/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import useWorkspaceState from '@busypeople/ui/hooks/workspace/use-state';
import { memberLabel } from '@busypeople/ui/lib/member';
import { cn } from '@busypeople/ui/lib/utils';

import { zodResolver } from '@hookform/resolvers/zod';
import { LogOut, Mail, Shield, ShieldOff, UserMinus } from 'lucide-react';
import { toast } from 'sonner';

type Member = WorkspacesWorkspaceMemberOutput;

interface IMemberInspectorProps {
    /** What the list was searched for: marked here too. */
    highlight?: string;
    member: Member;
    /** Changed: the member now, or null once removed. */
    onChanged: (member: Member | null) => void;
    /** The member is the one signed in. */
    self: boolean;
}

/** What an action on the member gave: shown under it. */
type Outcome =
    | { kind: 'error'; message: string }
    | { kind: 'link'; link: string }
    | { kind: 'sent' };

/**
 * One member, for the workspace's admins: their names here, their
 * invitation while they haven't chosen a password, their admin rights,
 * and their removal. An admin can't be removed, and nobody revokes their
 * own admin rights: the workspace always keeps one.
 */
export function MemberInspector({
    highlight = '',
    member,
    onChanged,
    self,
}: IMemberInspectorProps) {
    const { __, __n, __p, locale } = useI18N();
    const { workspaces: api } = useAPI();
    const { workspace } = useWorkspace();
    // A read-only workspace: the member shown, nothing changed or sent.
    const { readOnly } = useWorkspaceState();
    const { getLogger } = useLogger();
    const [invitation, setInvitation] = useState<null | Outcome>(null);
    const [rights, setRights] = useState<null | string>(null);
    const [signOutError, setSignOutError] = useState<null | string>(null);
    const [busy, setBusy] = useState(false);
    const picture = useMemberPicture(member.user_id);
    const { memberPictures } = useWorkspaceSettings();
    const name = memberLabel(member);
    const workspaceId = workspace?.id ?? '';
    const log = (what: string, err: unknown) =>
        getLogger('@busypeople/app/pages/workspace/members/inspector').debug(
            what,
            { user: member.user_id, ...describeError(err) },
        );

    const form = useForm<MemberNamesValues>({
        defaultValues: memberNamesOf(member),
        resolver: zodResolver(memberNamesSchema),
    });

    const nameRefused = useNameRefusal();
    const { members: naming } = useWorkspaceSettings();
    const saveNames = async (values: MemberNamesValues) => {
        const changes = toMemberPatchInput(member, values, naming);
        if (Object.keys(changes).length === 0) return;
        try {
            const res = await api.workspacesMembersUserIdPatch(
                workspaceId,
                member.user_id,
                changes,
            );
            form.reset(memberNamesOf(res.data));
            onChanged(res.data);
        } catch (err) {
            log('failed to save the names of a member', err);
            if (nameRefused(form, err)) return;
            if (!setServiceErrors(form, err)) {
                form.setError('root', {
                    message: __('The names could not be saved.'),
                });
            }
        }
    };

    const resend = async () => {
        setBusy(true);
        setInvitation(null);
        try {
            const res = await api.workspacesMembersUserIdInvitationPost(
                workspaceId,
                member.user_id,
            );
            setInvitation(
                res.data.activation_link
                    ? { kind: 'link', link: res.data.activation_link }
                    : { kind: 'sent' },
            );
        } catch (err) {
            log('failed to resend an invitation', err);
            const code = getServiceErrorCode(err);
            if (code === ResterrorsErrorTypeEnum.Conflict) {
                // They chose a password meanwhile.
                onChanged({ ...member, account: 'active' });
                return;
            }
            setInvitation({
                kind: 'error',
                message:
                    code === ResterrorsErrorTypeEnum.RateLimit
                        ? (getServiceErrorDetail(err) ??
                          __('An invitation can be resent once an hour.'))
                        : __('The invitation could not be sent.'),
            });
        } finally {
            setBusy(false);
        }
    };

    const toggleAdmin = async () => {
        setBusy(true);
        setRights(null);
        try {
            if (member.is_admin) {
                await api.workspacesAdminsUserIdDelete(
                    workspaceId,
                    member.user_id,
                );
            } else {
                await api.workspacesAdminsUserIdPut(
                    workspaceId,
                    member.user_id,
                );
            }
            onChanged({ ...member, is_admin: !member.is_admin });
        } catch (err) {
            log('failed to change the admin rights of a member', err);
            setRights(
                getServiceErrorCode(err) === ResterrorsErrorTypeEnum.SelfAdmin
                    ? __('You can’t remove your own admin rights.')
                    : __('The admin rights could not be changed.'),
            );
        } finally {
            setBusy(false);
        }
    };

    // Their sessions opened in this workspace end; those elsewhere stay, and
    // so does an admin's own current one.
    const signOut = async () => {
        setBusy(true);
        setSignOutError(null);
        try {
            const res = await api.workspacesMembersUserIdSessionsDelete(
                workspaceId,
                member.user_id,
            );
            toast.success(
                __n(
                    '%d session ended.',
                    '%d sessions ended.',
                    res.data.ended,
                    res.data.ended,
                ),
            );
        } catch (err) {
            log('failed to end the sessions of a member', err);
            setSignOutError(__('Their sessions could not be ended.'));
        } finally {
            setBusy(false);
        }
    };

    const remove = async () => {
        setBusy(true);
        setRights(null);
        try {
            await api.workspacesMembersUserIdDelete(
                workspaceId,
                member.user_id,
            );
            onChanged(null);
        } catch (err) {
            log('failed to remove a member', err);
            setRights(
                getServiceErrorCode(err) ===
                    ResterrorsErrorTypeEnum.MemberIsAdmin
                    ? __('Remove their admin rights first.')
                    : __('The member could not be removed.'),
            );
            setBusy(false);
        }
    };

    const section = cn('border-t', 'flex', 'flex-col', 'gap-3', 'pt-5');
    const heading = cn('font-medium', 'text-sm');
    const hint = cn('text-muted-foreground', 'text-xs');

    return (
        <div
            className={cn('flex', 'flex-col', 'gap-5', 'p-5')}
            data-slot="member-inspector"
        >
            <div className={cn('flex', 'flex-col', 'gap-1.5')}>
                <div
                    className={cn('flex', 'flex-wrap', 'gap-2', 'items-center')}
                >
                    <h2
                        className={cn(
                            'font-semibold',
                            'text-lg',
                            'tracking-tight',
                        )}
                    >
                        <Highlight
                            query={highlight}
                            text={fullName(member) || name}
                        />
                    </h2>
                    {fullName(member) && member.nickname && (
                        <span
                            className={cn('text-lg', 'text-muted-foreground')}
                            data-slot="member-nickname"
                        >
                            <Highlight
                                query={highlight}
                                text={member.nickname}
                            />
                        </span>
                    )}
                    {self && <Badge variant="outline">{__('You')}</Badge>}
                </div>
                {memberPosition(member) && (
                    <p
                        className={cn(
                            'text-muted-foreground',
                            'text-sm',
                            'truncate',
                        )}
                        data-slot="member-position"
                        title={memberPosition(member)}
                    >
                        <Highlight
                            query={highlight}
                            text={memberPosition(member)}
                        />
                    </p>
                )}
                <div
                    className={cn(
                        'flex',
                        'gap-1.5',
                        'items-center',
                        'text-muted-foreground',
                        'text-sm',
                    )}
                >
                    <Mail className={cn('shrink-0', 'size-3.5')} />
                    <span className={cn('break-all')}>
                        <Highlight query={highlight} text={member.email} />
                    </span>
                </div>
                <div
                    className={cn(
                        'flex',
                        'flex-wrap',
                        'gap-1.5',
                        'items-center',
                    )}
                >
                    {member.is_admin && <AdminBadge />}
                    <AccountBadge account={member.account} />
                    <span className={hint}>
                        {__(
                            'Member since %s',
                            formatDateTimeLocalized(
                                member.since,
                                locale,
                                DATE_FULL,
                            ),
                        )}
                    </span>
                </div>
            </div>

            {member.account === 'pending' && (
                <div className={section} data-slot="member-invitation">
                    <h3 className={heading}>{__('Invitation')}</h3>
                    <p className={hint}>
                        {__(
                            'They haven’t chosen a password yet. An invitation can be resent once an hour.',
                        )}
                    </p>
                    {!readOnly && (
                        <Button
                            className={cn('w-fit')}
                            disabled={busy}
                            size="sm"
                            type="button"
                            variant="outline"
                            onClick={() => void resend()}
                        >
                            <Mail className={cn('size-4')} />
                            {__('Resend invitation')}
                        </Button>
                    )}
                    {invitation?.kind === 'sent' && (
                        <p className={cn('text-sm')} role="status">
                            {__('Invitation sent to %s.', member.email)}
                        </p>
                    )}
                    {invitation?.kind === 'link' && (
                        <ActivationLink link={invitation.link} />
                    )}
                    {invitation?.kind === 'error' && (
                        <Alert variant="destructive">
                            <AlertDescription>
                                {invitation.message}
                            </AlertDescription>
                        </Alert>
                    )}
                </div>
            )}

            {/* Their picture: set or removed by the admin (they're told). */}
            {(memberPictures || member.picture) && (
                <div className={section} data-slot="member-picture-admin">
                    <h3 className={heading}>
                        {__p('member-section', 'Picture')}
                    </h3>
                    <div
                        className={cn(
                            'flex',
                            'flex-wrap',
                            'gap-3',
                            'items-center',
                        )}
                    >
                        <MemberPicture
                            colorKey={member.user_id}
                            name={memberAvatarName(member)}
                            picture={member.picture}
                            size="lg"
                        />
                        <PicturePicker
                            canUpload={memberPictures}
                            hasPicture={!!member.picture}
                            title={__('%s’s picture', name)}
                            onRemove={async () => {
                                try {
                                    await picture.remove();
                                    onChanged({ ...member, picture: null });
                                } catch (err) {
                                    toast.error((err as Error).message);
                                }
                            }}
                            onSave={async (blob) => {
                                onChanged(await picture.save(blob));
                            }}
                        />
                    </div>
                    <p className={hint}>
                        {__(
                            'They get a notification when you change or remove it.',
                        )}
                    </p>
                </div>
            )}

            <Form
                className={cn(section, 'gap-4')}
                form={form}
                onSubmit={saveNames}
            >
                <div className={cn('flex', 'flex-col', 'gap-1')}>
                    <h3 className={heading}>{__('Names in this workspace')}</h3>
                    <p className={hint}>
                        {__(
                            'How the other members see them here. Their other workspaces keep their own.',
                        )}
                    </p>
                </div>
                <FormRootError />
                <MemberNameFields control={form.control} disabled={readOnly} />
                {form.formState.isDirty && !readOnly && (
                    <div className={cn('flex', 'gap-2')}>
                        <FormSubmit>{__('Save')}</FormSubmit>
                        <Button
                            type="button"
                            variant="ghost"
                            onClick={() => form.reset()}
                        >
                            {__('Cancel')}
                        </Button>
                    </div>
                )}
            </Form>

            {readOnly ? (
                <ReadOnlyNote className={cn('justify-start', 'px-0')} />
            ) : (
                <div className={section} data-slot="member-access">
                    <h3 className={heading}>{__('Access')}</h3>
                    <div className={cn('flex', 'flex-col', 'gap-1.5')}>
                        <Button
                            className={cn('w-fit')}
                            confirmOnClick={{
                                message: member.is_admin
                                    ? __(
                                          '%s will no longer manage this workspace’s settings and members.',
                                          name,
                                      )
                                    : __(
                                          '%s will manage this workspace’s settings and members.',
                                          name,
                                      ),
                                title: member.is_admin
                                    ? __('Remove admin rights?')
                                    : __('Make them an admin?'),
                            }}
                            data-slot="member-admin-toggle"
                            disabled={busy || (self && member.is_admin)}
                            size="sm"
                            type="button"
                            variant="outline"
                            onClick={() => void toggleAdmin()}
                        >
                            {member.is_admin ? (
                                <ShieldOff className={cn('size-4')} />
                            ) : (
                                <Shield className={cn('size-4')} />
                            )}
                            {member.is_admin
                                ? __('Remove admin rights')
                                : __('Make admin')}
                        </Button>
                        {self && member.is_admin && (
                            <p className={hint}>
                                {__('You can’t remove your own admin rights.')}
                            </p>
                        )}
                    </div>
                    <div className={cn('flex', 'flex-col', 'gap-1.5')}>
                        <Button
                            className={cn('w-fit')}
                            confirmOnClick={{
                                message: self
                                    ? __(
                                          'Your other devices will have to sign in to this workspace again. This session stays.',
                                      )
                                    : __(
                                          '%s will have to sign in to this workspace again on every device. Their other workspaces are not affected.',
                                          name,
                                      ),
                                title: __('Sign out of this workspace?'),
                            }}
                            data-slot="member-sign-out"
                            disabled={busy}
                            size="sm"
                            type="button"
                            variant="outline"
                            onClick={() => void signOut()}
                        >
                            <LogOut className={cn('size-4')} />
                            {__('Sign out of this workspace')}
                        </Button>
                        {signOutError && (
                            <Alert variant="destructive">
                                <AlertDescription>
                                    {signOutError}
                                </AlertDescription>
                            </Alert>
                        )}
                    </div>
                    <div className={cn('flex', 'flex-col', 'gap-1.5')}>
                        <Button
                            className={cn('w-fit')}
                            confirmOnClick={{
                                message: __(
                                    '%s will lose access to this workspace. Their messages, tasks and events stay. Adding them back restores their access.',
                                    name,
                                ),
                                title: __('Remove %s?', name),
                            }}
                            data-slot="member-remove"
                            disabled={busy || member.is_admin}
                            size="sm"
                            type="button"
                            variant="destructive"
                            onClick={() => void remove()}
                        >
                            <UserMinus className={cn('size-4')} />
                            {__('Remove from workspace')}
                        </Button>
                        {member.is_admin && (
                            <p className={hint}>
                                {__('Remove their admin rights first.')}
                            </p>
                        )}
                    </div>
                    {rights && (
                        <Alert variant="destructive">
                            <AlertDescription>{rights}</AlertDescription>
                        </Alert>
                    )}
                </div>
            )}
        </div>
    );
}
