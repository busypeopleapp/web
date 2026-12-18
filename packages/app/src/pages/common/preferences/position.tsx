import { useEffect } from 'react';
import { useForm } from 'react-hook-form';

import {
    positionSchema,
    type PositionValues,
    positionValues,
    toPositionInput,
} from '@busypeople/app/pages/common/preferences/position-schema';
import { PreferencesSection } from '@busypeople/app/pages/common/preferences/section';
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
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import useWorkspaceState from '@busypeople/ui/hooks/workspace/use-state';
import { cn } from '@busypeople/ui/lib/utils';

import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';

/**
 * What the member does in this workspace ("Designer"), shown under their
 * name. Theirs to change, unlike their names.
 */
export function PositionSection() {
    const { __ } = useI18N();
    const { workspaces: api } = useAPI();
    const { workspace } = useWorkspace();
    // A read-only workspace: shown, not changed.
    const { readOnly } = useWorkspaceState();
    const { user } = useAuth();
    const { getLogger } = useLogger();
    const workspaceId = workspace?.id ?? '';
    const userId = user?.id ?? '';
    const member = useAPIQuery(
        () => api.workspacesMembersUserIdGet(workspaceId, userId),
        [api, userId, workspaceId],
        '@busypeople/app/pages/common/preferences/position:member',
    );
    const form = useForm<PositionValues>({
        defaultValues: positionValues({}),
        resolver: zodResolver(positionSchema),
    });
    useEffect(() => {
        if (member.data) form.reset(positionValues(member.data));
    }, [form, member.data]);

    const save = async (values: PositionValues) => {
        try {
            const res = await api.workspacesMembersMePatch(
                workspaceId,
                toPositionInput(values),
            );
            form.reset(positionValues(res.data));
            toast.success(__('Your position was saved.'));
        } catch (err) {
            getLogger(
                '@busypeople/app/pages/common/preferences/position',
            ).debug('failed to save the position', describeError(err));
            if (!setServiceErrors(form, err)) {
                form.setError('root', {
                    message: __('Your position could not be saved.'),
                });
            }
        }
    };

    return (
        <PreferencesSection
            description={__(
                'What you do here, shown under your name. Only in this workspace.',
            )}
            id="position"
            title={__('Position in %s', workspace?.name ?? '')}
        >
            {!member.data ? (
                member.error ? (
                    <p className={cn('text-destructive', 'text-sm')}>
                        {__('Your position could not be loaded.')}
                    </p>
                ) : (
                    <Skeleton className={cn('h-16', 'w-full')} />
                )
            ) : (
                <Form
                    className={cn('flex', 'flex-col', 'gap-4')}
                    form={form}
                    onSubmit={save}
                >
                    <FormRootError />
                    <FormInput
                        autoComplete="organization-title"
                        control={form.control}
                        controlDisabled={readOnly}
                        description={__(
                            'Designer, Head of sales… Leave empty for none.',
                        )}
                        label={__('Position')}
                        name="position"
                    />
                    {readOnly ? (
                        <ReadOnlyNote className={cn('justify-start', 'px-0')} />
                    ) : (
                        <div>
                            <FormSubmit disabled={!form.formState.isDirty}>
                                {__('Save')}
                            </FormSubmit>
                        </div>
                    )}
                </Form>
            )}
        </PreferencesSection>
    );
}
