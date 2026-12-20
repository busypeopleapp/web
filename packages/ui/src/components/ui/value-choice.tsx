import { Label } from '@busypeople/ui/components/label';
import {
    RadioGroup,
    RadioGroupItem,
} from '@busypeople/ui/components/radio-group';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@busypeople/ui/components/select';
import { cn } from '@busypeople/ui/lib/utils';

/** One of the values allowed, with its label when it doesn't speak for itself. */
export interface IValueChoiceOption {
    label?: string;
    value: string;
}

/** Up to this many values, all shown at once (radios); more: a select. */
const RADIO_MAX = 3;

interface IValueChoiceProps {
    /** The name read by assistive technologies. */
    'aria-label'?: string;
    disabled?: boolean;
    id?: string;
    invalid?: boolean;
    onValueChange: (value: string) => void;
    /** The only values allowed (a server's list): each one's label shown. */
    options: IValueChoiceOption[];
    value: string;
}

/**
 * Picks one of a fixed list of values: radios when the list is short, a
 * select otherwise. Each value shows its label, or itself without one.
 */
function ValueChoice({
    'aria-label': ariaLabel,
    disabled,
    id,
    invalid,
    onValueChange,
    options,
    value,
}: IValueChoiceProps) {
    if (options.length <= RADIO_MAX) {
        return (
            <RadioGroup
                aria-invalid={invalid}
                aria-label={ariaLabel}
                className={cn('gap-2')}
                data-slot="value-choice"
                disabled={disabled}
                id={id}
                value={value}
                onValueChange={onValueChange}
            >
                {options.map((option) => (
                    <Label className={cn('font-normal')} key={option.value}>
                        <RadioGroupItem value={option.value} />
                        {option.label ?? option.value}
                    </Label>
                ))}
            </RadioGroup>
        );
    }
    return (
        <Select disabled={disabled} value={value} onValueChange={onValueChange}>
            <SelectTrigger
                aria-invalid={invalid}
                aria-label={ariaLabel}
                className={cn('w-full')}
                data-slot="value-choice"
                id={id}
            >
                <SelectValue />
            </SelectTrigger>
            <SelectContent>
                {options.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                        {option.label ?? option.value}
                    </SelectItem>
                ))}
            </SelectContent>
        </Select>
    );
}

export { ValueChoice };
