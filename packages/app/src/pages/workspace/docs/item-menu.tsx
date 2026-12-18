import type { ComponentType, ReactNode } from 'react';

import { useDocsActions } from '@busypeople/app/pages/workspace/docs/actions-context';
import {
    type DocsItemAction,
    type IDocsItem,
    itemActions,
} from '@busypeople/lib/documents/item-actions';
import { Button } from '@busypeople/ui/components/button';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@busypeople/ui/components/dropdown-menu';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useWorkspaceSettings from '@busypeople/ui/hooks/workspace-settings/use';
import useWorkspaceState from '@busypeople/ui/hooks/workspace/use-state';
import { cn } from '@busypeople/ui/lib/utils';

import {
    Ellipsis,
    FileDown,
    FilePlus,
    FileUp,
    FolderInput,
    FolderPlus,
    KeyRound,
    Link2,
    Pencil,
    Trash2,
} from 'lucide-react';

const ICONS: Record<DocsItemAction, typeof Pencil> = {
    access: KeyRound,
    'copy-link': Link2,
    export: FileDown,
    import: FileUp,
    move: FolderInput,
    'new-document': FilePlus,
    'new-folder': FolderPlus,
    rename: Pencil,
    trash: Trash2,
};

/** The actions left in a read-only workspace. */
const READ_ONLY_ACTIONS = new Set<DocsItemAction>([
    'access',
    'copy-link',
    'export',
]);

/**
 * A folder's or page's actions, in a "⋯" menu: those the user's access
 * allows (see `itemActions`), the trash last, apart.
 */
export function DocsItemMenu({
    align = 'start',
    className,
    extra = [],
    item,
    side,
    trigger,
}: {
    align?: 'center' | 'end' | 'start';
    /** The "⋯" button's classes (shown on hover in the tree…). */
    className?: string;
    /** Entries of the page showing it, first (its details on mobile…). */
    extra?: {
        icon: ComponentType;
        label: string;
        onSelect: () => void;
    }[];
    item: IDocsItem;
    side?: 'bottom' | 'right';
    /** Replaces the "⋯" button. */
    trigger?: ReactNode;
}) {
    const { __, __p } = useI18N();
    const { run } = useDocsActions();
    const label = (action: DocsItemAction): string => {
        switch (action) {
            case 'access':
                return __p('documents-action', 'Share');
            case 'copy-link':
                return __('Copy link');
            case 'export':
                return __('Export…');
            case 'import':
                return __('Import a page…');
            case 'move':
                return __('Move');
            case 'new-document':
                return __('New page');
            case 'new-folder':
                return __('New folder');
            case 'rename':
                return __('Rename');
            case 'trash':
                return __('Move to trash');
        }
    };
    const { documents: settings } = useWorkspaceSettings();
    const { readOnly } = useWorkspaceState();
    // A read-only workspace: only what reads (its link, an export, who has
    // access).
    const actions = itemActions(item, settings).filter(
        (action) => !readOnly || READ_ONLY_ACTIONS.has(action),
    );
    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                {trigger ?? (
                    <Button
                        aria-label={__('Actions for %s', item.name)}
                        className={cn(
                            'data-[state=open]:bg-accent',
                            'data-[state=open]:opacity-100',
                            className,
                        )}
                        size="icon-xs"
                        title={__('Actions for %s', item.name)}
                        variant="ghost"
                    >
                        <Ellipsis />
                    </Button>
                )}
            </DropdownMenuTrigger>
            <DropdownMenuContent align={align} side={side}>
                {extra.map((entry) => (
                    <DropdownMenuItem
                        key={entry.label}
                        onSelect={entry.onSelect}
                    >
                        <entry.icon />
                        {entry.label}
                    </DropdownMenuItem>
                ))}
                {extra.length > 0 && actions.length > 0 && (
                    <DropdownMenuSeparator />
                )}
                {actions.map((action) => {
                    const Icon = ICONS[action];
                    return [
                        action === 'trash' && (
                            <DropdownMenuSeparator key="separator" />
                        ),
                        <DropdownMenuItem
                            destructive={action === 'trash'}
                            key={action}
                            onSelect={() => run(item, action)}
                        >
                            <Icon />
                            {label(action)}
                        </DropdownMenuItem>,
                    ];
                })}
            </DropdownMenuContent>
        </DropdownMenu>
    );
}
