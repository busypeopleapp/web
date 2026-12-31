import * as React from 'react';
import type { Matcher } from 'react-day-picker';
import type { Control } from 'react-hook-form';

import {
    type FormValue,
    formText,
    type IFormInput,
    isFormPicker,
} from '@busypeople/lib/chats/forms/read';
import { readMoment, writeMoment } from '@busypeople/lib/chats/forms/zone';
import { parseNumber, writeNumber } from '@busypeople/lib/numbers/parse';
import { matchWords } from '@busypeople/lib/strings/match';
import { DateTime } from '@busypeople/lib/time/types';
import { BotFormPicker } from '@busypeople/ui/components/bot-form-picker';
import { Button } from '@busypeople/ui/components/button';
import { Checkbox } from '@busypeople/ui/components/checkbox';
import { ChoicePicker } from '@busypeople/ui/components/choice-picker';
import { DatePicker } from '@busypeople/ui/components/date-picker';
import { DateTimePicker } from '@busypeople/ui/components/date-time-picker';
import { FormField } from '@busypeople/ui/components/form';
import { Input } from '@busypeople/ui/components/input';
import { Label } from '@busypeople/ui/components/label';
import {
    RadioGroup,
    RadioGroupItem,
} from '@busypeople/ui/components/radio-group';
import { Switch } from '@busypeople/ui/components/switch';
import { Textarea } from '@busypeople/ui/components/textarea';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import {
    type BotFormFields,
    fieldOf,
} from '@busypeople/ui/lib/bot-form-fields';
import { calendarDay } from '@busypeople/ui/lib/calendar-day';
import { isDeviceZone } from '@busypeople/ui/lib/time-zone';
import { cn } from '@busypeople/ui/lib/utils';

import { X } from 'lucide-react';

/** What a control gets, whatever its type. */
interface IControlProps {
    describedBy?: string;
    id: string;
    input: IFormInput;
    invalid: boolean;
    /** Not to be changed now, or ever (`readonly`). */
    locked: boolean;
    onBlur: () => void;
    onChange: (value: FormValue | undefined) => void;
    placeholder?: string;
    required?: boolean;
    value: FormValue | null | undefined;
    /** The form's time zone; null until the server says it. */
    zone: null | string;
}

const asText = (value: IControlProps['value']) =>
    typeof value === 'string' ? value : '';

const asList = (value: IControlProps['value']): string[] =>
    Array.isArray(value)
        ? value
        : typeof value === 'string' && value
          ? [value]
          : [];

/** The kind of keyboard and field, by type. */
const TEXT_TYPES: Partial<
    Record<IFormInput['type'], React.HTMLInputTypeAttribute>
> = { email: 'email', phone: 'tel', url: 'url' };

/** A number as the person writes it; what isn't one stays, to be corrected. */
function NumberControl({
    describedBy,
    id,
    invalid,
    locked,
    onBlur,
    onChange,
    placeholder,
    required,
    value,
}: IControlProps) {
    const { locale } = useI18N();
    const code = locale?.luxonCode ?? 'en-US';
    const [text, setText] = React.useState(() =>
        typeof value === 'number' ? writeNumber(value, code) : asText(value),
    );
    // Changed by something else than typing: written again.
    const [known, setKnown] = React.useState(value);
    if (value !== known) {
        setKnown(value);
        setText(
            typeof value === 'number'
                ? writeNumber(value, code)
                : asText(value),
        );
    }
    return (
        <Input
            aria-describedby={describedBy}
            aria-invalid={invalid}
            autoComplete="off"
            id={id}
            inputMode="decimal"
            placeholder={placeholder}
            readOnly={locked}
            required={required}
            value={text}
            onBlur={onBlur}
            onChange={(e) => {
                const typed = e.target.value;
                const next = typed.trim()
                    ? (parseNumber(typed, code) ?? typed)
                    : undefined;
                setText(typed);
                setKnown(next);
                onChange(next);
            }}
        />
    );
}

/** The days outside `min` and `max`, those of now being the zone's. */
function outsideDays(input: IFormInput, zone: null | string): Matcher[] {
    const day = (bound: number | string | undefined) => {
        if (typeof bound !== 'string') return null;
        const isNow = bound === 'today' || bound === 'now';
        // Not known yet: the schema checks it later.
        if (isNow && !zone) return null;
        const at = isNow
            ? DateTime.now().setZone(zone!)
            : input.type === 'datetime' && zone
              ? readMoment(bound, zone)
              : DateTime.fromISO(bound);
        return at && calendarDay(at);
    };
    const before = day(input.rules.min);
    const after = day(input.rules.max);
    return [...(before ? [{ before }] : []), ...(after ? [{ after }] : [])];
}

function DateControl({
    describedBy,
    id,
    input,
    invalid,
    locked,
    onChange,
    placeholder,
    required,
    value,
    zone,
}: IControlProps) {
    const at = DateTime.fromISO(asText(value));
    return (
        <DatePicker
            aria-describedby={describedBy}
            aria-invalid={invalid}
            disabled={locked}
            disabledDays={outsideDays(input, zone)}
            id={id}
            placeholder={placeholder}
            required={required}
            today={zone ? DateTime.now().setZone(zone) : undefined}
            value={at.isValid ? at : undefined}
            onChange={(date) => onChange(date?.toFormat('yyyy-MM-dd'))}
        />
    );
}

/** A moment, in the form's time zone: named when it isn't the browser's. */
function DateTimeControl({
    describedBy,
    id,
    input,
    invalid,
    locked,
    onChange,
    placeholder,
    required,
    value,
    zone,
}: IControlProps) {
    const zoneId = React.useId();
    const named = zone && !isDeviceZone(zone) ? zone : null;
    return (
        <div className={cn('flex', 'flex-col', 'gap-1')}>
            <DateTimePicker
                aria-describedby={
                    [named && zoneId, describedBy].filter(Boolean).join(' ') ||
                    undefined
                }
                aria-invalid={invalid}
                // Which time it is can't be told before the zone is known.
                disabled={locked || !zone}
                disabledDays={outsideDays(input, zone)}
                id={id}
                placeholder={placeholder}
                required={required}
                value={(zone && readMoment(value, zone)) || undefined}
                zone={zone ?? undefined}
                onChange={(date) =>
                    onChange(date && zone ? writeMoment(date, zone) : undefined)
                }
            />
            {named && (
                <span
                    className={cn('text-muted-foreground', 'text-xs')}
                    data-slot="bot-form-zone"
                    id={zoneId}
                >
                    {named.replaceAll('_', ' ')}
                </span>
            )}
        </div>
    );
}

/** The options of a `select` shown all at once. */
function OptionsControl({
    describedBy,
    id,
    input,
    invalid,
    locked,
    onBlur,
    onChange,
    required,
    value,
}: IControlProps) {
    const { locale } = useI18N();
    const chosen = asList(value);
    const text = (option: IFormInput['options'][number]) => (
        <span className={cn('flex', 'flex-col', 'gap-1', 'wrap-anywhere')}>
            {formText(option.label, locale?.code)}
            {option.description && (
                <span className={cn('text-muted-foreground', 'text-xs')}>
                    {formText(option.description, locale?.code)}
                </span>
            )}
        </span>
    );
    const look = cn('font-normal', 'items-start', 'leading-snug');
    const name = formText(input.label, locale?.code);
    if (input.multiple) {
        return (
            <div
                aria-describedby={describedBy}
                aria-label={name}
                className={cn('flex', 'flex-col', 'gap-3')}
                id={id}
                role="group"
                onBlur={onBlur}
            >
                {input.options.map((option) => (
                    <Label className={look} key={option.id}>
                        <Checkbox
                            aria-invalid={invalid}
                            checked={chosen.includes(option.id)}
                            disabled={locked}
                            onCheckedChange={(checked) =>
                                onChange(
                                    checked === true
                                        ? [...chosen, option.id]
                                        : chosen.filter(
                                              (one) => one !== option.id,
                                          ),
                                )
                            }
                        />
                        {text(option)}
                    </Label>
                ))}
            </div>
        );
    }
    return (
        <RadioGroup
            aria-describedby={describedBy}
            aria-label={name}
            aria-required={required}
            disabled={locked}
            id={id}
            value={chosen[0] ?? ''}
            onBlur={onBlur}
            onValueChange={onChange}
        >
            {input.options.map((option) => (
                <Label className={look} key={option.id}>
                    <RadioGroupItem aria-invalid={invalid} value={option.id} />
                    {text(option)}
                </Label>
            ))}
        </RadioGroup>
    );
}

/** The options of a `select` in a list to open. */
function MenuControl({
    describedBy,
    id,
    input,
    invalid,
    locked,
    onChange,
    placeholder,
    required,
    value,
}: IControlProps) {
    const { __, locale } = useI18N();
    const [query, setQuery] = React.useState('');
    const choices = input.options.map((option) => ({
        description:
            option.description && formText(option.description, locale?.code),
        id: option.id,
        label: formText(option.label, locale?.code),
    }));
    return (
        <ChoicePicker
            aria-describedby={describedBy}
            aria-invalid={invalid}
            choices={choices.filter(
                (choice) => !query.trim() || !!matchWords(choice.label, query),
            )}
            disabled={locked}
            empty={__('Nothing found.')}
            id={id}
            lookup={(one) =>
                choices.find((choice) => choice.id === one) ?? null
            }
            multiple={input.multiple}
            placeholder={placeholder}
            query={query}
            required={required}
            value={asList(value)}
            onChange={(ids) => onChange(input.multiple ? ids : ids[0])}
            onQueryChange={setQuery}
        />
    );
}

function InputControl(props: IControlProps) {
    const {
        describedBy,
        id,
        input,
        invalid,
        locked,
        onBlur,
        onChange,
        placeholder,
        required,
        value,
    } = props;
    const shared = {
        'aria-describedby': describedBy,
        'aria-invalid': invalid,
        id,
        onBlur,
        required,
    };
    if (isFormPicker(input.type)) {
        return (
            <BotFormPicker
                aria-describedby={describedBy}
                aria-invalid={invalid}
                disabled={locked}
                id={id}
                input={input}
                multiple={input.multiple}
                placeholder={placeholder}
                required={required}
                value={asList(value)}
                onChange={(ids) => onChange(input.multiple ? ids : ids[0])}
            />
        );
    }
    switch (input.type) {
        case 'checkbox':
            return (
                <Checkbox
                    {...shared}
                    checked={value === true}
                    disabled={locked}
                    onCheckedChange={(checked) => onChange(checked === true)}
                />
            );
        case 'date':
            return <DateControl {...props} />;
        case 'datetime':
            return <DateTimeControl {...props} />;
        case 'multiline':
            return (
                <Textarea
                    {...shared}
                    className={cn('max-h-80')}
                    placeholder={placeholder}
                    readOnly={locked}
                    value={asText(value)}
                    onChange={(e) => onChange(e.target.value)}
                />
            );
        case 'number':
            return <NumberControl {...props} />;
        case 'select':
            return input.display === 'options' ? (
                <OptionsControl {...props} />
            ) : (
                <MenuControl {...props} />
            );
        case 'switch':
            return (
                <Switch
                    {...shared}
                    checked={value === true}
                    disabled={locked}
                    onCheckedChange={onChange}
                />
            );
        case 'time':
            return (
                <Input
                    {...shared}
                    readOnly={locked}
                    type="time"
                    value={asText(value)}
                    onChange={(e) => onChange(e.target.value || undefined)}
                />
            );
        default:
            return (
                <Input
                    {...shared}
                    autoComplete="off"
                    placeholder={placeholder}
                    readOnly={locked}
                    type={TEXT_TYPES[input.type] ?? 'text'}
                    value={asText(value)}
                    onChange={(e) => onChange(e.target.value)}
                />
            );
    }
}

/** Those with nothing of their own to take the choice back. */
const canClear = (input: IFormInput) =>
    !input.multiple &&
    (input.type === 'date' ||
        input.type === 'datetime' ||
        input.type === 'select' ||
        isFormPicker(input.type));

/** An input of a bot's form: its label, its control, its help, its error. */
function BotFormInput({
    control,
    input,
    locked,
    onChanged,
    zone,
}: {
    control: Control<BotFormFields>;
    input: IFormInput;
    /** Nothing can be changed: the form was sent, or is over. */
    locked: boolean;
    onChanged: () => void;
    /** The form's time zone; null until the server says it. */
    zone: null | string;
}) {
    const { __, locale } = useI18N();
    const isBoolean = input.type === 'checkbox' || input.type === 'switch';
    const label = formText(input.label, locale?.code);
    return (
        <FormField
            control={control}
            description={input.help && formText(input.help, locale?.code)}
            label={label}
            labelClassName={cn('wrap-anywhere')}
            name={fieldOf(input.id)}
            orientation={isBoolean ? 'horizontal' : 'vertical'}
            // A switch may always be off.
            required={input.required && input.type !== 'switch'}
        >
            {({ describedBy, field, id, invalid, required }) => {
                const change = (value: FormValue | undefined) => {
                    field.onChange(value);
                    onChanged();
                };
                const made = (
                    <InputControl
                        describedBy={describedBy}
                        id={id}
                        input={input}
                        invalid={invalid}
                        locked={locked || input.readonly}
                        placeholder={
                            input.placeholder &&
                            formText(input.placeholder, locale?.code)
                        }
                        required={required}
                        value={field.value}
                        zone={zone}
                        onBlur={field.onBlur}
                        onChange={change}
                    />
                );
                if (!canClear(input)) return made;
                return (
                    <div className={cn('flex', 'gap-1', 'items-start')}>
                        <div className={cn('grow', 'min-w-0')}>{made}</div>
                        {!required &&
                            !locked &&
                            !input.readonly &&
                            !!field.value && (
                                <Button
                                    aria-label={__('Clear %s', label)}
                                    size="icon"
                                    type="button"
                                    variant="ghost"
                                    onClick={() => {
                                        change(undefined);
                                        document.getElementById(id)?.focus();
                                    }}
                                >
                                    <X aria-hidden />
                                </Button>
                            )}
                    </div>
                );
            }}
        </FormField>
    );
}

export { BotFormInput };
