import * as React from 'react';

import { Input } from '@busypeople/ui/components/input';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

import { Pipette, X } from 'lucide-react';

interface IColorPickerProps {
    /**
     * Additional CSS class names applied to the wrapper.
     */
    className?: string;
    /**
     * Disables both the swatch and the hex input.
     */
    disabled?: boolean;
    /**
     * Callback fired with the new color value. Called with `''` when the
     * user clears the selection.
     */
    onValueChange?: (value: string) => void;
    /**
     * Placeholder shown in the hex text input when empty.
     */
    placeholder?: string;
    /**
     * Must be filled: said to assistive technologies (`aria-required`).
     */
    required?: boolean;
    /**
     * Current color value (free-form string, e.g. `"#0a0"`). Empty string
     * means no color is set.
     */
    value?: string;
}

/**
 * Color picker combining a clickable swatch (powered by the native
 * `<input type="color">` overlay) with a free-form hex text input. A clear
 * button appears when a value is set. `onValueChange` is fired both for
 * native picker changes and text edits, mirroring the API contract where an
 * empty string represents "no color".
 */
function ColorPicker({
    className,
    disabled,
    onValueChange,
    placeholder,
    required,
    value,
}: IColorPickerProps) {
    const { __ } = useI18N();
    const current = value ?? '';
    return (
        <div
            className={cn('flex', 'gap-2', 'items-center', className)}
            data-slot="color-picker"
        >
            <div
                className={cn(
                    'border',
                    'border-input',
                    'overflow-hidden',
                    'relative',
                    'rounded-md',
                    'shrink-0',
                    'size-9',
                )}
                data-slot="color-picker-swatch"
                style={{ backgroundColor: current || 'transparent' }}
            >
                <input
                    aria-label={__('Pick a color')}
                    className={cn(
                        'absolute',
                        'cursor-pointer',
                        'disabled:cursor-not-allowed',
                        'h-full',
                        'inset-0',
                        'opacity-0',
                        'w-full',
                        'z-10',
                    )}
                    data-slot="color-picker-input"
                    disabled={disabled}
                    type="color"
                    value={current || '#000000'}
                    onChange={(e) => onValueChange?.(e.target.value)}
                />
                <Pipette
                    aria-hidden
                    className={cn(
                        'absolute',
                        'inset-0',
                        'm-auto',
                        'mix-blend-difference',
                        'pointer-events-none',
                        'size-4',
                        'text-white',
                    )}
                />
            </div>
            <Input
                className={cn('flex-1', 'min-w-0')}
                disabled={disabled}
                placeholder={placeholder ?? __('#hex')}
                required={required}
                value={current}
                onChange={(e) => onValueChange?.(e.target.value)}
            />
            <button
                aria-hidden={!current || disabled}
                aria-label={__('Clear color')}
                className={cn(
                    'flex',
                    'h-9',
                    'hover:text-foreground',
                    'items-center',
                    'justify-center',
                    'rounded-md',
                    'shrink-0',
                    'text-muted-foreground',
                    'w-9',

                    (!current || disabled) && 'invisible',
                )}
                data-slot="color-picker-clear"
                disabled={!current || disabled}
                tabIndex={!current || disabled ? -1 : undefined}
                type="button"
                onClick={() => onValueChange?.('')}
            >
                <X className={cn('size-4')} />
            </button>
        </div>
    );
}

export { ColorPicker, type IColorPickerProps };
