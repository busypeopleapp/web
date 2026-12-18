import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@busypeople/ui/components/select';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

interface ILabelPrioritySelectProps {
    /** Its accessible name, when no label points at it. */
    'aria-label'?: string;
    className?: string;
    disabled?: boolean;
    id?: string;
    onValueChange: (priority: number) => void;
    /** 0 (highest) to 5 (lowest). */
    value: number;
}

/**
 * A category's priority: 0 (highest, shown first) to 5 (lowest), 3 by
 * default. It orders categories everywhere, and decides which labels show
 * when only some fit.
 */
function LabelPrioritySelect({
    'aria-label': ariaLabel,
    className,
    disabled,
    id,
    onValueChange,
    value,
}: ILabelPrioritySelectProps) {
    const { __ } = useI18N();
    const names: Record<number, string> = {
        0: __('0 · highest'),
        3: __('3 · default'),
        5: __('5 · lowest'),
    };
    return (
        <Select
            disabled={disabled}
            value={String(value)}
            onValueChange={(next) => onValueChange(Number(next))}
        >
            <SelectTrigger
                aria-label={ariaLabel}
                className={cn('h-8', 'min-w-32', className)}
                id={id}
            >
                <SelectValue />
            </SelectTrigger>
            <SelectContent>
                {[0, 1, 2, 3, 4, 5].map((p) => (
                    <SelectItem key={p} value={String(p)}>
                        {names[p] ?? String(p)}
                    </SelectItem>
                ))}
            </SelectContent>
        </Select>
    );
}

export { LabelPrioritySelect };
