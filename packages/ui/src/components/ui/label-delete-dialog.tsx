import * as React from 'react';

import type { ILabelShown } from '@busypeople/lib/labels/display';
import {
    AlertDialog,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '@busypeople/ui/components/alert-dialog';
import { Button } from '@busypeople/ui/components/button';
import { LabelChip } from '@busypeople/ui/components/label-chip';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

/** What's about to be deleted. */
type LabelDeletion =
    | {
          /** Items carrying one of its values, when known. */
          items?: number;
          kind: 'category';
          name: string;
          /** How many values go with it. */
          values: number;
      }
    | {
          /** Items carrying it, when known. */
          items?: number;
          kind: 'value';
          label: ILabelShown;
      };

/**
 * Confirms deleting a category (with its values) or a value: how many
 * tasks (a project's labels) or pages carry it lose it, and for tasks,
 * saved board filters drop it. Stays open while deleting; a failure is
 * said here.
 */
function LabelDeleteDialog({
    deletion,
    onConfirm,
    onOpenChange,
    scope,
}: {
    /** What's deleted; null: closed. */
    deletion: LabelDeletion | null;
    onConfirm: () => Promise<void>;
    onOpenChange: (open: boolean) => void;
    /** A project's labels (on tasks), or the workspace's (on pages). */
    scope: 'pages' | 'tasks';
}) {
    const { __, __n } = useI18N();
    const [busy, setBusy] = React.useState(false);
    const [failed, setFailed] = React.useState(false);

    const confirm = async () => {
        setBusy(true);
        setFailed(false);
        try {
            await onConfirm();
            onOpenChange(false);
        } catch {
            setFailed(true);
        } finally {
            setBusy(false);
        }
    };

    const items = deletion?.items;
    return (
        <AlertDialog
            open={!!deletion}
            onOpenChange={(open) => {
                if (busy) return;
                setFailed(false);
                onOpenChange(open);
            }}
        >
            <AlertDialogContent>
                <AlertDialogHeader>
                    <AlertDialogTitle>
                        {deletion?.kind === 'category'
                            ? __('Delete the category “%s”?', deletion.name)
                            : __('Delete this value?')}
                    </AlertDialogTitle>
                    <AlertDialogDescription asChild>
                        <div className={cn('flex', 'flex-col', 'gap-2')}>
                            {deletion?.kind === 'value' && (
                                <LabelChip
                                    className={cn('self-start')}
                                    label={deletion.label}
                                />
                            )}
                            {deletion?.kind === 'category' && (
                                <p>
                                    {__n(
                                        'Its %d value goes with it.',
                                        'Its %d values go with it.',
                                        deletion.values,
                                        deletion.values,
                                    )}
                                </p>
                            )}
                            {items !== undefined && (
                                <p>
                                    {scope === 'tasks'
                                        ? items === 0
                                            ? __('No task carries it.')
                                            : __n(
                                                  '%d task loses it.',
                                                  '%d tasks lose it.',
                                                  items,
                                                  items,
                                              )
                                        : items === 0
                                          ? __('No page carries it.')
                                          : __n(
                                                '%d page loses it.',
                                                '%d pages lose it.',
                                                items,
                                                items,
                                            )}
                                </p>
                            )}
                            {scope === 'tasks' && (
                                <p>
                                    {__(
                                        'Saved board filters using it drop it.',
                                    )}
                                </p>
                            )}
                        </div>
                    </AlertDialogDescription>
                </AlertDialogHeader>
                {failed && (
                    <p
                        className={cn('text-destructive', 'text-sm')}
                        role="alert"
                    >
                        {__('It could not be deleted. Try again.')}
                    </p>
                )}
                <AlertDialogFooter>
                    <AlertDialogCancel disabled={busy}>
                        {__('Cancel')}
                    </AlertDialogCancel>
                    <Button
                        disabled={busy}
                        type="button"
                        variant="destructive"
                        onClick={() => void confirm()}
                    >
                        {__('Delete')}
                    </Button>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    );
}

export { type LabelDeletion, LabelDeleteDialog };
