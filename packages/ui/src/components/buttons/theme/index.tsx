import * as React from 'react';

import type { Theme } from '@busypeople/ui/hooks/theme/context';
import { useTheme } from '@busypeople/ui/hooks/theme/use';
import { cn } from '@busypeople/ui/lib/utils';

import {
    CheckIcon,
    type LucideIcon,
    MonitorIcon,
    MoonIcon,
    SunIcon,
} from 'lucide-react';
import { DropdownMenu } from 'radix-ui';

const themeOptions: { icon: LucideIcon; label: string; value: Theme }[] = [
    { icon: SunIcon, label: 'Light', value: 'light' },
    { icon: MoonIcon, label: 'Dark', value: 'dark' },
    { icon: MonitorIcon, label: 'System', value: 'system' },
];

const themeIcons: Record<Theme, LucideIcon> = {
    dark: MoonIcon,
    light: SunIcon,
    system: MonitorIcon,
};

interface IThemeButtonProps extends React.ComponentProps<
    typeof DropdownMenu.Trigger
> {
    /**
     * Additional CSS class names to apply to the trigger button.
     */
    className?: string;
}

/**
 * A dropdown button that displays the current theme icon and allows
 * the user to switch between light, dark, and system themes.
 *
 * @remarks Requires {@link ThemeProvider} — must be wrapped in a ThemeProvider context.
 */
function ThemeButton({ className, ...props }: IThemeButtonProps) {
    const { setTheme, theme } = useTheme();
    const Icon = themeIcons[theme];

    return (
        <DropdownMenu.Root>
            <DropdownMenu.Trigger
                className={cn(
                    'cursor-pointer',
                    'focus-visible:border-ring',
                    'focus-visible:ring-[3px]',
                    'focus-visible:ring-ring/50',
                    'font-medium',
                    'hover:bg-accent',
                    'hover:text-accent-foreground',
                    'inline-flex',
                    'items-center',
                    'justify-center',
                    'outline-none',
                    'rounded-md',
                    'select-none',
                    'size-9',
                    'text-sm',

                    className,
                )}
                data-slot="theme-button"
                {...props}
            >
                <Icon className={'size-4'} />
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
                <DropdownMenu.Content
                    align="end"
                    className={cn(
                        'bg-popover',
                        'border',
                        'data-[side=bottom]:slide-in-from-top-2',
                        'data-[side=left]:slide-in-from-right-2',
                        'data-[side=right]:slide-in-from-left-2',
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
                    sideOffset={8}
                >
                    <DropdownMenu.RadioGroup
                        value={theme}
                        onValueChange={(v) => setTheme(v as Theme)}
                    >
                        {themeOptions.map((option) => (
                            <DropdownMenu.RadioItem
                                className={cn(
                                    'cursor-default',
                                    'data-disabled:opacity-50',
                                    'data-disabled:pointer-events-none',
                                    'flex',
                                    'focus:bg-accent',
                                    'focus:text-accent-foreground',
                                    'gap-2',
                                    'items-center',
                                    'outline-none',
                                    'pl-8',
                                    'pr-2',
                                    'py-1.5',
                                    'relative',
                                    'rounded-sm',
                                    'select-none',
                                    'text-sm',
                                )}
                                key={option.value}
                                value={option.value}
                            >
                                <span
                                    className={cn(
                                        'absolute',
                                        'flex',
                                        'items-center',
                                        'justify-center',
                                        'left-2',
                                        'pointer-events-none',
                                        'size-3.5',
                                    )}
                                >
                                    <DropdownMenu.ItemIndicator>
                                        <CheckIcon className="size-4" />
                                    </DropdownMenu.ItemIndicator>
                                </span>
                                <option.icon className="size-4" />
                                <span>{option.label}</span>
                            </DropdownMenu.RadioItem>
                        ))}
                    </DropdownMenu.RadioGroup>
                </DropdownMenu.Content>
            </DropdownMenu.Portal>
        </DropdownMenu.Root>
    );
}

export { ThemeButton, type IThemeButtonProps };
