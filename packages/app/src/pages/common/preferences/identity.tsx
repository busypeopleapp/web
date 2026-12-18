import { useEffect } from 'react';
import { useForm } from 'react-hook-form';

import { useIsWorkspaceAdmin } from '@busypeople/app/layouts/use-workspace-admin';
import {
    identitySchema,
    type IdentityValues,
    identityValues,
    toIdentityInput,
} from '@busypeople/app/pages/common/preferences/identity-schema';
import { PreferencesSection } from '@busypeople/app/pages/common/preferences/section';
import { useNameRefusal } from '@busypeople/app/pages/workspace/members/use-name-refusal';
import { describeError } from '@busypeople/lib/error/describe';
import { setServiceErrors } from '@busypeople/lib/form/set-service-errors';
import {
    Form,
    FormInput,
    FormRootError,
    FormSubmit,
} from '@busypeople/ui/components/form';
import { ReadOnlyNote } from '@busypeople/ui/components/read-only-note';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQuery from '@busypeople/ui/hooks/api/use-query';
import useAuth from '@busypeople/ui/hooks/auth/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useWorkspaceSettings from '@busypeople/ui/hooks/workspace-settings/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import useWorkspaceState from '@busypeople/ui/hooks/workspace/use-state';
import { cn } from '@busypeople/ui/lib/utils';

import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';

/**
 * The member's civility and names in this workspace, as others see them.
 * Workspace and instance admins change them here (the server lets only
 * them); others see them, and ask an admin.
 */
export function IdentitySection() {
    const { __, __p } = useI18N();
    const { users: usersApi, workspaces: api } = useAPI();
    const { workspace } = useWorkspace();
    const { user } = useAuth();
    const { getLogger } = useLogger();
    // What the workspace doesn't use, hidden (its values stay stored).
    const { members: naming } = useWorkspaceSettings();
    const nameRefused = useNameRefusal();
    // As the server checks it: a workspace admin by membership changes
    // them as a member's, an instance admin as a user's.
    const workspaceAdmin = useIsWorkspaceAdmin({ instanceAdmins: false });
    const instanceAdmin = !!user?.instance_admin;
    // A read-only workspace: shown, changed by nobody.
    const { readOnly } = useWorkspaceState();
    const canEdit = !readOnly && (workspaceAdmin || instanceAdmin);
    const workspaceId = workspace?.id ?? '';
    const userId = user?.id ?? '';
    const member = useAPIQuery(
        () => api.workspacesMembersUserIdGet(workspaceId, userId),
        [api, userId, workspaceId],
        '@busypeople/app/pages/common/preferences/identity:member',
    );
    const form = useForm<IdentityValues>({
        defaultValues: identityValues({}),
        resolver: zodResolver(identitySchema),
    });
    useEffect(() => {
        if (member.data) form.reset(identityValues(member.data));
    }, [form, member.data]);

    const save = async (values: IdentityValues) => {
        try {
            const input = toIdentityInput(values, naming);
            const res = workspaceAdmin
                ? await api.workspacesMembersUserIdPatch(
                      workspaceId,
                      userId,
                      input,
                  )
                : await usersApi.usersUserIdNamesWorkspacePatch(
                      userId,
                      workspaceId,
                      input,
                  );
            form.reset(identityValues(res.data));
            toast.success(__('Your name was saved.'));
        } catch (err) {
            getLogger(
                '@busypeople/app/pages/common/preferences/identity',
            ).debug('failed to save the names', describeError(err));
            if (nameRefused(form, err)) return;
            if (!setServiceErrors(form, err)) {
                form.setError('root', {
                    message: __('Your name could not be saved.'),
                });
            }
        }
    };

    const allFields: {
        label: string;
        name: keyof IdentityValues;
        placeholder?: string;
    }[] = [
        {
            label: __p('person-name', 'Civility'),
            name: 'title',
            placeholder: __('Mr, Ms, Dr…'),
        },
        { label: __p('person-name', 'First name'), name: 'first_name' },
        { label: __p('person-name', 'Middle name'), name: 'middle_name' },
        { label: __p('person-name', 'Last name'), name: 'last_name' },
        { label: __p('person-name', 'Nickname'), name: 'nickname' },
    ];
    const fields = allFields.filter(
        (f) =>
            (f.name !== 'title' || naming.civility) &&
            (f.name !== 'nickname' || naming.nicknames),
    );

    return (
        <PreferencesSection
            description={__('How you appear to the others in this workspace.')}
            id="identity"
            title={__('Your name')}
        >
            {!member.data ? (
                member.error ? (
                    <p className={cn('text-destructive', 'text-sm')}>
                        {__('Your name could not be loaded.')}
                    </p>
                ) : (
                    <Skeleton className={cn('h-32', 'w-full')} />
                )
            ) : canEdit ? (
                <Form
                    className={cn('flex', 'flex-col', 'gap-4')}
                    form={form}
                    onSubmit={save}
                >
                    <FormRootError />
                    <div className={cn('gap-4', 'grid', 'sm:grid-cols-2')}>
                        {fields.map((f) => (
                            <FormInput
                                autoComplete={
                                    f.name === 'title'
                                        ? 'honorific-prefix'
                                        : f.name === 'first_name'
                                          ? 'given-name'
                                          : f.name === 'middle_name'
                                            ? 'additional-name'
                                            : f.name === 'last_name'
                                              ? 'family-name'
                                              : 'nickname'
                                }
                                control={form.control}
                                key={f.name}
                                label={f.label}
                                name={f.name}
                                placeholder={f.placeholder}
                                required={
                                    f.name === 'first_name' ||
                                    f.name === 'last_name'
                                }
                            />
                        ))}
                    </div>
                    <div>
                        <FormSubmit disabled={!form.formState.isDirty}>
                            {__('Save')}
                        </FormSubmit>
                    </div>
                </Form>
            ) : (
                <>
                    <dl
                        className={cn(
                            'gap-x-6',
                            'gap-y-3',
                            'grid',
                            'sm:grid-cols-2',
                            'text-sm',
                        )}
                    >
                        {fields.map((f) => (
                            <div key={f.name}>
                                <dt
                                    className={cn(
                                        'text-muted-foreground',
                                        'text-xs',
                                    )}
                                >
                                    {f.label}
                                </dt>
                                <dd>{member.data?.[f.name] || '—'}</dd>
                            </div>
                        ))}
                    </dl>
                    {readOnly ? (
                        <ReadOnlyNote className={cn('justify-start', 'px-0')} />
                    ) : (
                        <p className={cn('text-muted-foreground', 'text-xs')}>
                            {__('To change them, ask a workspace admin.')}
                        </p>
                    )}
                </>
            )}
        </PreferencesSection>
    );
}
