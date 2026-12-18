import { useState } from 'react';

import { FormSection } from '@busypeople/app/pages/admin/storages/form';
import useRefreshWorkspace from '@busypeople/app/pages/admin/workspaces/use-refresh-workspace';
import { describeError } from '@busypeople/lib/error/describe';
import {
    getServiceErrorMessage,
    isSaaSManagedError,
    isServiceError,
} from '@busypeople/lib/error/service.error';
import {
    parseWorkspaceState,
    type WorkspaceState,
} from '@busypeople/lib/workspaces/state';
import type { WorkspacesWorkspaceOutput } from '@busypeople/server/client/api';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '@busypeople/ui/components/alert-dialog';
import { Label } from '@busypeople/ui/components/label';
import {
    RadioGroup,
    RadioGroupItem,
} from '@busypeople/ui/components/radio-group';
import useAPI from '@busypeople/ui/hooks/api/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import { cn } from '@busypeople/ui/lib/utils';

import { toast } from 'sonner';

interface IWorkspaceStateSectionProps {
    /** Changed: the workspace as the server returned it. */
    onChanged: (workspace: WorkspacesWorkspaceOutput) => void;
    workspace: WorkspacesWorkspaceOutput;
}

/**
 * What the workspace's members may do: everything, only read, or nothing.
 * Applied at once; read-only and locked are confirmed first, saying what
 * members lose. Back to active needs no confirmation.
 */
export function WorkspaceStateSection({
    onChanged,
    workspace,
}: IWorkspaceStateSectionProps) {
    const { __, __p } = useI18N();
    const { workspaces: api } = useAPI();
    const { getLogger } = useLogger();
    const current = parseWorkspaceState(workspace.state);
    // The state waiting for its confirmation.
    const [pending, setPending] = useState<null | WorkspaceState>(null);
    const [saving, setSaving] = useState(false);
    const refresh = useRefreshWorkspace(onChanged);

    const states: {
        description: string;
        label: string;
        value: WorkspaceState;
    }[] = [
        {
            description: __('Members can do everything.'),
            label: __p('workspace-state', 'Active'),
            value: 'active',
        },
        {
            description: __(
                'Members can read and export, and keep their own reading state, but change nothing.',
            ),
            label: __p('workspace-state', 'Read-only'),
            value: 'read_only',
        },
        {
            description: __(
                'Members can do nothing but see a page saying the workspace is locked.',
            ),
            label: __p('workspace-state', 'Locked'),
            value: 'locked',
        },
    ];

    const apply = async (state: WorkspaceState) => {
        const logger = getLogger(
            '@busypeople/app/pages/admin/workspaces/state-section:apply',
        );
        setSaving(true);
        try {
            const saved = (await api.workspacesIdPatch(workspace.id, { state }))
                .data;
            logger.info('workspace state changed', { id: workspace.id, state });
            onChanged(saved);
        } catch (err) {
            logger.debug('failed to change a workspace state', {
                id: workspace.id,
                state,
                ...describeError(err),
            });
            // The SaaS manages it: said in a toast already.
            if (isSaaSManagedError(err)) {
                await refresh(workspace);
                return;
            }
            toast.error(
                isServiceError(err)
                    ? getServiceErrorMessage(err)
                    : __('Failed to change the workspace state.'),
            );
        } finally {
            setSaving(false);
        }
    };

    return (
        <FormSection
            description={__(
                'What members may do in this workspace. Instance administrators only.',
            )}
            title={__p('workspace-state', 'State')}
        >
            <RadioGroup
                aria-label={__p('workspace-state', 'State')}
                className={cn('gap-3')}
                disabled={saving}
                value={current}
                onValueChange={(v) => {
                    const state = parseWorkspaceState(v);
                    if (state === current) return;
                    // Giving back is never confirmed.
                    if (state === 'active') void apply(state);
                    else setPending(state);
                }}
            >
                {states.map(({ description, label, value }) => (
                    <div
                        className={cn('flex', 'gap-2', 'items-start')}
                        key={value}
                    >
                        <RadioGroupItem
                            className={cn('mt-0.5')}
                            id={`workspace-state-${value}`}
                            value={value}
                        />
                        <Label
                            className={cn(
                                'flex',
                                'flex-col',
                                'font-normal',
                                'gap-0.5',
                                'items-start',
                            )}
                            htmlFor={`workspace-state-${value}`}
                        >
                            <span className={cn('font-medium')}>{label}</span>
                            <span
                                className={cn(
                                    'text-muted-foreground',
                                    'text-xs',
                                )}
                            >
                                {description}
                            </span>
                        </Label>
                    </div>
                ))}
            </RadioGroup>

            <AlertDialog
                open={pending !== null}
                onOpenChange={(open) => {
                    if (!open) setPending(null);
                }}
            >
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>
                            {pending === 'locked'
                                ? // @gettext: %s is the workspace's name
                                  __('Lock %s?', workspace.name)
                                : // @gettext: %s is the workspace's name
                                  __('Make %s read-only?', workspace.name)}
                        </AlertDialogTitle>
                        <AlertDialogDescription>
                            {pending === 'locked'
                                ? __(
                                      'Its members can no longer open anything in it: they only see a page saying it is locked. Their AI and calendar apps stop too. Nothing is deleted, and you can make it active again at any time.',
                                  )
                                : __(
                                      'Its members can still read and export everything, but can no longer change anything: no messages, comments, tasks, documents, events or calls. Nothing is deleted, and you can make it active again at any time.',
                                  )}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>{__('Cancel')}</AlertDialogCancel>
                        <AlertDialogAction
                            className={cn('bg-destructive', 'text-white')}
                            onClick={() => {
                                if (pending) void apply(pending);
                                setPending(null);
                            }}
                        >
                            {pending === 'locked'
                                ? __('Lock workspace')
                                : __('Make read-only')}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </FormSection>
    );
}
