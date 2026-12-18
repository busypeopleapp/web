import { useState } from 'react';
import { useForm } from 'react-hook-form';

import { ActivationLink } from '@busypeople/app/pages/workspace/members/account';
import { ChoicePicker } from '@busypeople/app/pages/workspace/members/choice-picker';
import { MemberNameFields } from '@busypeople/app/pages/workspace/members/name-fields';
import {
    memberAddDefaults,
    memberAddSchema,
    type MemberAddValues,
    toMemberPostInput,
} from '@busypeople/app/pages/workspace/members/schema';
import { useNameRefusal } from '@busypeople/app/pages/workspace/members/use-name-refusal';
import { describeError } from '@busypeople/lib/error/describe';
import { getServiceErrorCode } from '@busypeople/lib/error/service.error';
import { setServiceErrors } from '@busypeople/lib/form/set-service-errors';
import {
    ResterrorsErrorTypeEnum,
    type WorkspacesPostMemberOutput,
} from '@busypeople/server/client/api';
import { Button } from '@busypeople/ui/components/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@busypeople/ui/components/dialog';
import {
    Form,
    FormCheckbox,
    FormField,
    FormInput,
    FormRootError,
    FormSelect,
    FormSubmit,
} from '@busypeople/ui/components/form';
import { InstanceContact } from '@busypeople/ui/components/instance-contact';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQuery from '@busypeople/ui/hooks/api/use-query';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import { useMemberDisplayName } from '@busypeople/ui/hooks/members/use-member';
import useWorkspaceSettings from '@busypeople/ui/hooks/workspace-settings/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

import { zodResolver } from '@hookform/resolvers/zod';

interface IMemberAddDialogProps {
    /** Added: the new member, as the server returned them. */
    onAdded: (member: WorkspacesPostMemberOutput) => void;
    onOpenChange: (open: boolean) => void;
    open: boolean;
}

/** How many projects and groups are offered. */
const OFFERED = 100;

/**
 * Adds someone to the workspace by their email, with their names here,
 * and the projects and groups they start in (their Home shows them, their
 * people and pages to read). BusyPeople invites a new account, or tells an
 * existing one. Then what they joined, and the invitation link to pass on
 * when the instance sends no emails.
 */
export function MemberAddDialog({
    onAdded,
    onOpenChange,
    open,
}: IMemberAddDialogProps) {
    const { __, locales } = useI18N();
    const nameOf = useMemberDisplayName();
    const { projects: projectsApi, workspaces: api } = useAPI();
    const { workspace } = useWorkspace();
    // Read once opened.
    const { data: choices } = useAPIQuery(
        () =>
            workspace && open
                ? Promise.all([
                      projectsApi.projectsGet(
                          workspace.id,
                          `items=0-${OFFERED - 1}`,
                          undefined,
                          'hide',
                      ),
                      api.workspacesGroupsGet(
                          workspace.id,
                          `items=0-${OFFERED - 1}`,
                      ),
                  ]).then(([projects, groups]) => ({
                      data: {
                          groups: groups.data.list.map((g) => ({
                              id: g.id,
                              name: g.name,
                          })),
                          projects: projects.data.list.map((p) => ({
                              id: p.id,
                              name: p.name,
                          })),
                      },
                  }))
                : Promise.resolve({ data: null }),
        [api, open, projectsApi, workspace],
        '@busypeople/app/pages/workspace/members/add-dialog:choices',
    );
    const { getLogger } = useLogger();
    const nameRefused = useNameRefusal();
    const { members: naming } = useWorkspaceSettings();
    // Added, with a link to give them: shown before closing.
    const [added, setAdded] = useState<null | WorkspacesPostMemberOutput>(null);

    const form = useForm<MemberAddValues>({
        defaultValues: memberAddDefaults,
        resolver: zodResolver(memberAddSchema),
    });

    const change = (next: boolean) => {
        if (!next) {
            form.reset(memberAddDefaults);
            setAdded(null);
        }
        onOpenChange(next);
    };

    const onSubmit = async (values: MemberAddValues) => {
        if (!workspace) return;
        try {
            const res = await api.workspacesMembersPost(
                workspace.id,
                toMemberPostInput(values, naming),
            );
            onAdded(res.data);
            const joined =
                res.data.projects.length > 0 || res.data.groups.length > 0;
            if (res.data.activation_link || joined) {
                setAdded(res.data);
            } else {
                change(false);
            }
        } catch (err) {
            getLogger(
                '@busypeople/app/pages/workspace/members/add-dialog:onSubmit',
            ).debug('failed to add a member', describeError(err));
            if (
                getServiceErrorCode(err) === ResterrorsErrorTypeEnum.PlanQuota
            ) {
                form.setError('root', {
                    message: __(
                        'Your plan’s member limit is reached. Remove a member, or ask your instance administrators to change your plan.',
                    ),
                    type: 'plan',
                });
                return;
            }
            if (nameRefused(form, err)) return;
            const handled = setServiceErrors(form, err, {
                conflict: {
                    field: 'email',
                    message: __('Already a member of this workspace.'),
                },
            });
            if (!handled) {
                form.setError('root', {
                    message: __('The member could not be added.'),
                });
            }
        }
    };

    return (
        <Dialog open={open} onOpenChange={change}>
            <DialogContent
                // A column: the title, then the form, whose fields scroll
                // between it and the buttons (always in sight).
                className={cn(
                    'flex',
                    'flex-col',
                    'overflow-y-hidden',
                    'sm:max-w-lg',
                )}
                data-slot="member-add-dialog"
            >
                <DialogHeader>
                    <DialogTitle>{__('Add a member')}</DialogTitle>
                    <DialogDescription>
                        {__(
                            'Someone new gets an email inviting them to choose a password; someone with an account is told they were added.',
                        )}
                    </DialogDescription>
                </DialogHeader>
                {added ? (
                    <>
                        <p className={cn('text-sm')}>
                            {__('%s was added.', nameOf(added))}
                        </p>
                        {added.projects.length > 0 && (
                            <p className={cn('text-sm')}>
                                {__(
                                    'Projects: %s.',
                                    added.projects
                                        .map((p) => p.name)
                                        .join(', '),
                                )}
                            </p>
                        )}
                        {added.groups.length > 0 && (
                            <p className={cn('text-sm')}>
                                {__(
                                    'Groups: %s.',
                                    added.groups.map((g) => g.name).join(', '),
                                )}
                            </p>
                        )}
                        {added.activation_link && (
                            <ActivationLink link={added.activation_link} />
                        )}
                        <DialogFooter>
                            <Button type="button" onClick={() => change(false)}>
                                {__('Done')}
                            </Button>
                        </DialogFooter>
                    </>
                ) : (
                    <Form
                        className={cn('flex', 'flex-col', 'gap-4', 'min-h-0')}
                        form={form}
                        onSubmit={onSubmit}
                    >
                        <div
                            className={cn(
                                // Room for the focus rings at the edges.
                                '-mx-6',
                                'flex',
                                'flex-col',
                                'gap-4',
                                'min-h-0',
                                'overflow-y-auto',
                                'px-6',
                                'py-1',
                            )}
                            data-slot="member-add-fields"
                        >
                            <FormRootError />
                            {form.formState.errors.root?.type === 'plan' && (
                                <InstanceContact />
                            )}
                            <FormInput
                                control={form.control}
                                label={__('Email')}
                                name="email"
                                required
                                type="email"
                            />
                            <MemberNameFields control={form.control} />
                            <FormSelect
                                control={form.control}
                                description={__(
                                    'For a new account: the language of its emails and screens. An existing account keeps its own.',
                                )}
                                label={__('Language')}
                                name="locale"
                                options={[
                                    {
                                        label: __('Workspace default'),
                                        value: 'default',
                                    },
                                    ...locales.map((l) => ({
                                        label: `${l.flag} ${l.localizedName}`,
                                        value: l.code,
                                    })),
                                ]}
                            />
                            <FormField
                                control={form.control}
                                description={__(
                                    'They start in them: their Home shows the people and the pages to read first.',
                                )}
                                label={__('Projects')}
                                name="projects"
                            >
                                {({ field, id, invalid }) => (
                                    <ChoicePicker
                                        id={id}
                                        invalid={invalid}
                                        options={choices?.projects ?? null}
                                        value={field.value}
                                        onChange={field.onChange}
                                    />
                                )}
                            </FormField>
                            <FormField
                                control={form.control}
                                label={__('Groups')}
                                name="groups"
                            >
                                {({ field, id, invalid }) => (
                                    <ChoicePicker
                                        id={id}
                                        invalid={invalid}
                                        options={choices?.groups ?? null}
                                        value={field.value}
                                        onChange={field.onChange}
                                    />
                                )}
                            </FormField>
                            <FormCheckbox
                                control={form.control}
                                description={__(
                                    'They can change the workspace settings and members.',
                                )}
                                label={__('Make them an admin')}
                                name="admin"
                            />
                        </div>
                        <DialogFooter className={cn('shrink-0')}>
                            <Button
                                type="button"
                                variant="ghost"
                                onClick={() => change(false)}
                            >
                                {__('Cancel')}
                            </Button>
                            <FormSubmit>{__('Add')}</FormSubmit>
                        </DialogFooter>
                    </Form>
                )}
            </DialogContent>
        </Dialog>
    );
}
