import { useState } from 'react';

import { EraseMyDataDialog } from '@busypeople/app/pages/common/erase-my-data/dialog';
import { PreferencesSection } from '@busypeople/app/pages/common/preferences/section';
import { Button } from '@busypeople/ui/components/button';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

import { Trash2 } from 'lucide-react';

/**
 * The danger zone of the user's preferences in a workspace: deleting their
 * own data from it. Every member has it, admins included, whatever the
 * workspace's state.
 */
export function EraseMyDataSection({ id }: { id: string }) {
    const { __, __p } = useI18N();
    const [open, setOpen] = useState(false);
    return (
        <PreferencesSection
            description={__(
                'Leave this workspace for good and delete what you wrote in it. Your account and your other workspaces stay.',
            )}
            id={id}
            title={__p('preferences-section', 'Danger zone')}
        >
            <div
                className={cn(
                    'border',
                    'border-destructive/40',
                    'flex',
                    'flex-wrap',
                    'gap-3',
                    'items-center',
                    'justify-between',
                    'p-4',
                    'rounded-lg',
                )}
                data-slot="erase-my-data"
            >
                <span className={cn('font-medium', 'text-sm')}>
                    {__('Delete my data from this workspace')}
                </span>
                <Button
                    className={cn('text-destructive')}
                    variant="outline"
                    onClick={() => setOpen(true)}
                >
                    <Trash2 className={cn('size-4')} />
                    {__('Delete my data')}
                </Button>
            </div>
            <EraseMyDataDialog
                canOpenMembers
                open={open}
                onOpenChange={setOpen}
            />
        </PreferencesSection>
    );
}
