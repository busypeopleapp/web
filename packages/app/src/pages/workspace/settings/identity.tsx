import { useMemo } from 'react';
import { useForm } from 'react-hook-form';

import type { WorkspaceIdentityField } from '@busypeople/app/pages/workspace/settings/identity-keys';
import { describeError } from '@busypeople/lib/error/describe';
import { setServiceErrors } from '@busypeople/lib/form/set-service-errors';
import type { WorkspacesWorkspaceOutput } from '@busypeople/server/client/api';
import { zWorkspacesPatchInput } from '@busypeople/server/zod/zod.gen';
import { Alert, AlertDescription } from '@busypeople/ui/components/alert';
import { Button } from '@busypeople/ui/components/button';
import {
    Form,
    FormInput,
    FormRootError,
    FormSubmit,
    FormTextarea,
} from '@busypeople/ui/components/form';
import { Highlight } from '@busypeople/ui/components/highlight';
import { InstanceContact } from '@busypeople/ui/components/instance-contact';
import { ReadOnlyNote } from '@busypeople/ui/components/read-only-note';
import useAPI from '@busypeople/ui/hooks/api/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import useWorkspaceState from '@busypeople/ui/hooks/workspace/use-state';
import { cn } from '@busypeople/ui/lib/utils';

import { zodResolver } from '@hookform/resolvers/zod';
import { Link2 } from 'lucide-react';
import * as z from 'zod';

interface IIdentityInspectorProps {
    /** Its category's title. */
    category?: string;
    /** Changes it (a workspace admin); else read only. */
    editable: boolean;
    field: WorkspaceIdentityField;
    /** What the list was searched for: marked here too. */
    highlight?: string;
    /** Saved: the workspace as the server returned it. */
    onSaved: (workspace: WorkspacesWorkspaceOutput) => void;
}

/**
 * The workspace's name or description, to read and change. Its address
 * (the slug) is not changed here: only the instance admins do.
 */
export function WorkspaceIdentityInspector({
    category,
    editable: admin,
    field,
    highlight = '',
    onSaved,
}: IIdentityInspectorProps) {
    const { __ } = useI18N();
    const { workspaces: api } = useAPI();
    const { appDomain, workspace } = useWorkspace();
    const { getLogger } = useLogger();
    // A read-only workspace: its name and description shown, not changed.
    const { readOnly } = useWorkspaceState();
    const editable = admin && !readOnly;

    const schema = useMemo(
        () =>
            z
                .object({
                    value:
                        field === 'name'
                            ? zWorkspacesPatchInput.shape.name.unwrap().unwrap()
                            : z.string(),
                })
                .superRefine(({ value }, ctx) => {
                    // Reported as a missing value: the error map translates it.
                    if (field === 'name' && value.trim() === '') {
                        ctx.addIssue({
                            code: 'invalid_type',
                            expected: 'string',
                            input: undefined,
                            path: ['value'],
                        });
                    }
                }),
        [field],
    );
    const form = useForm<{ value: string }>({
        defaultValues: { value: workspace?.[field] ?? '' },
        resolver: zodResolver(schema),
    });

    const save = async ({ value }: { value: string }) => {
        if (!workspace) return;
        try {
            const res = await api.workspacesPatch(workspace.id, {
                [field]: value.trim(),
            });
            form.reset({ value: res.data[field] });
            onSaved(res.data);
        } catch (err) {
            getLogger(
                '@busypeople/app/pages/workspace/settings/identity:save',
            ).debug('failed to change the workspace', {
                field,
                ...describeError(err),
            });
            if (
                !setServiceErrors(form, err, {
                    fields: { [field]: 'value' },
                })
            ) {
                form.setError('root', {
                    message: __('The workspace could not be saved.'),
                });
            }
        }
    };

    const title = field === 'name' ? __('Name') : __('Description');
    const dirty = form.formState.isDirty;
    const address =
        workspace && appDomain ? `${workspace.slug}.${appDomain}` : '';

    return (
        <div
            className={cn('flex', 'flex-col', 'gap-5', 'p-5')}
            data-slot="workspace-identity-inspector"
        >
            <div className={cn('flex', 'flex-col', 'gap-1.5')}>
                {category && (
                    <span className={cn('text-muted-foreground', 'text-xs')}>
                        {category}
                    </span>
                )}
                <h2
                    className={cn('font-semibold', 'text-lg', 'tracking-tight')}
                >
                    <Highlight query={highlight} text={title} />
                </h2>
                <p className={cn('text-muted-foreground', 'text-sm')}>
                    {field === 'name'
                        ? __('What the workspace is called, everywhere.')
                        : __(
                              'What the workspace is for, shown to its members.',
                          )}
                </p>
            </div>

            <Form
                className={cn('flex', 'flex-col', 'gap-3')}
                form={form}
                onSubmit={save}
            >
                {field === 'name' ? (
                    <FormInput
                        autoComplete="off"
                        control={form.control}
                        controlDisabled={!editable}
                        description={__('Up to 64 characters.')}
                        label={__('Value')}
                        name="value"
                        required
                    />
                ) : (
                    <FormTextarea
                        control={form.control}
                        controlDisabled={!editable}
                        description={__('Leave empty for none.')}
                        label={__('Value')}
                        name="value"
                    />
                )}
                <FormRootError />
                {admin && readOnly && (
                    <ReadOnlyNote className={cn('justify-start', 'px-0')} />
                )}
                {editable && dirty && (
                    <div className={cn('flex', 'flex-wrap', 'gap-2')}>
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

            {field === 'name' && address && (
                <Alert data-slot="workspace-address">
                    <Link2 />
                    <AlertDescription>
                        {__(
                            'The workspace’s address, %s, doesn’t change with its name. Only your instance administrators can change it.',
                            address,
                        )}
                    </AlertDescription>
                </Alert>
            )}
            {field === 'name' && editable && <InstanceContact />}
        </div>
    );
}
