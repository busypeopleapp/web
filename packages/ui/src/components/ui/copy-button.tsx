import * as React from 'react';

import { Button, type IButtonProps } from '@busypeople/ui/components/button';
import useI18N from '@busypeople/ui/hooks/i18n/use';

import { Check, Copy } from 'lucide-react';

/** How long the button says the value was copied. */
const COPIED_MS = 2000;

interface ICopyButtonProps extends Pick<
    IButtonProps,
    'className' | 'size' | 'variant'
> {
    /**
     * Only the icon: `label` (else "Copy") then names it for screen
     * readers.
     */
    iconOnly?: boolean;
    /** What the button says, "Copy" by default. */
    label?: string;
    /** The text written to the clipboard. */
    value: string;
}

/**
 * Copies a value to the clipboard: says "Copied" (and shows a check) for a
 * moment once done. Outline by default.
 */
export function CopyButton({
    className,
    iconOnly,
    label,
    size,
    value,
    variant = 'outline',
}: ICopyButtonProps) {
    const { __p } = useI18N();
    const [copied, setCopied] = React.useState(false);
    React.useEffect(() => {
        if (!copied) return;
        const timer = setTimeout(() => setCopied(false), COPIED_MS);
        return () => clearTimeout(timer);
    }, [copied]);

    const text = copied
        ? __p('clipboard', 'Copied')
        : (label ?? __p('clipboard', 'Copy'));
    return (
        <Button
            aria-label={iconOnly ? text : undefined}
            className={className}
            data-copied={copied || undefined}
            data-slot="copy-button"
            size={size ?? (iconOnly ? 'icon' : undefined)}
            type="button"
            variant={variant}
            onClick={() =>
                void navigator.clipboard
                    .writeText(value)
                    .then(() => setCopied(true))
            }
        >
            {copied ? <Check /> : <Copy />}
            {!iconOnly && text}
        </Button>
    );
}
