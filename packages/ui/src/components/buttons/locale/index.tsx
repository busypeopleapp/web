import * as React from 'react';

import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

import { CheckIcon } from 'lucide-react';
import { DropdownMenu } from 'radix-ui';

interface ILocaleButtonProps extends React.ComponentProps<
    typeof DropdownMenu.Trigger
> {
    /**
     * Additional CSS class names to apply to the trigger button.
     */
    className?: string;
}

/**
 * A dropdown button that displays the current locale flag and allows
 * the user to switch between available locales.
 *
 * @remarks Requires `I18NProvider` — must be wrapped in an I18NProvider context.
 */
function LocaleButton({ className, ...props }: ILocaleButtonProps) {
    const { locale, locales, setLocale } = useI18N();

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
                data-slot="locale-button"
                {...props}
            >
                <span className={cn('text-lg', 'leading-none')}>
                    {locale.flag}
                </span>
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
                        value={locale.code}
                        onValueChange={setLocale}
                    >
                        {locales.map((l) => (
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
                                key={l.code}
                                value={l.code}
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
                                <span>{l.flag}</span>
                                <span>{l.localizedName}</span>
                            </DropdownMenu.RadioItem>
                        ))}
                    </DropdownMenu.RadioGroup>
                </DropdownMenu.Content>
            </DropdownMenu.Portal>
        </DropdownMenu.Root>
    );
}

export { LocaleButton, type ILocaleButtonProps };
