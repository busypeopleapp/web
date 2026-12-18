import * as React from 'react';

import { Button } from '@busypeople/ui/components/button';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useWorkspaceState from '@busypeople/ui/hooks/workspace/use-state';
import { cn } from '@busypeople/ui/lib/utils';

import { Plus } from 'lucide-react';
import { DropdownMenu } from 'radix-ui';

/** Something to add to a message: a poll, later documents… */
export interface IChatAddItem {
    icon: React.ComponentType<React.SVGProps<SVGSVGElement>>;
    label: string;
    onSelect: () => void;
}

/**
 * The "+" next to the message box: a menu of what can be added to a
 * message (a poll for now). Nothing shows without items, nor in a
 * read-only workspace.
 */
function ChatAddMenu({ items }: { items: IChatAddItem[] }) {
    const { __ } = useI18N();
    const { readOnly } = useWorkspaceState();
    if (items.length === 0 || readOnly) return null;
    return (
        <DropdownMenu.Root>
            <DropdownMenu.Trigger asChild>
                <Button
                    aria-label={__('Add to the message')}
                    size="icon"
                    title={__('Add to the message')}
                    type="button"
                    variant="ghost"
                >
                    <Plus />
                </Button>
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
                <DropdownMenu.Content
                    align="start"
                    className={cn(
                        'bg-popover',
                        'border',
                        'data-[side=bottom]:slide-in-from-top-2',
                        'data-[side=top]:slide-in-from-bottom-2',
                        'data-[state=closed]:fade-out-0',
                        'data-[state=closed]:zoom-out-95',
                        'data-[state=open]:animate-in',
                        'data-[state=open]:fade-in-0',
                        'data-[state=open]:zoom-in-95',
                        'min-w-40',
                        'origin-(--radix-dropdown-menu-content-transform-origin)',
                        'overflow-hidden',
                        'p-1',
                        'rounded-md',
                        'shadow-md',
                        'text-popover-foreground',
                        'z-50',
                    )}
                    data-slot="chat-add-menu"
                    side="top"
                    sideOffset={8}
                >
                    {items.map((item) => (
                        <DropdownMenu.Item
                            className={cn(
                                'cursor-default',
                                'flex',
                                'focus:bg-accent',
                                'focus:text-accent-foreground',
                                'gap-2',
                                'items-center',
                                'outline-none',
                                'px-2',
                                'py-1.5',
                                'rounded-sm',
                                'select-none',
                                'text-sm',
                            )}
                            key={item.label}
                            onSelect={item.onSelect}
                        >
                            <item.icon className={cn('size-4')} />
                            {item.label}
                        </DropdownMenu.Item>
                    ))}
                </DropdownMenu.Content>
            </DropdownMenu.Portal>
        </DropdownMenu.Root>
    );
}

export { ChatAddMenu };
