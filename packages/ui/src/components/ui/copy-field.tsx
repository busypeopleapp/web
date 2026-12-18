import { CopyButton } from '@busypeople/ui/components/copy-button';
import { Input } from '@busypeople/ui/components/input';
import { cn } from '@busypeople/ui/lib/utils';

/**
 * A value to paste elsewhere (a link, a password, a server address):
 * read-only, selected on focus, with a button copying it.
 */
export function CopyField({
    label,
    slot,
    value,
}: {
    /** Its name, for screen readers. */
    label: string;
    /** `data-slot` of the field, to find it. */
    slot?: string;
    value: string;
}) {
    return (
        <div className={cn('flex', 'gap-2')} data-slot="copy-field">
            <Input
                aria-label={label}
                className={cn('font-mono', 'text-xs')}
                data-slot={slot}
                readOnly
                value={value}
                // Whole, to copy by hand too: on a click, the mouse would
                // otherwise drop the selection made on focus.
                onClick={(e) => e.currentTarget.select()}
                onFocus={(e) => e.currentTarget.select()}
            />
            <CopyButton value={value} />
        </div>
    );
}
