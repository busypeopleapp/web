import { useCallback } from 'react';

import {
    type BrokenRule,
    formText,
    type IFormInput,
} from '@busypeople/lib/chats/forms/read';
import { writeNumber } from '@busypeople/lib/numbers/parse';
import { DateTime } from '@busypeople/lib/time/types';
import useI18N from '@busypeople/ui/hooks/i18n/use';

/**
 * What to say of a rule an input breaks: the integration's words, else the
 * app's, with the moments in the form's time zone.
 */
export default function useBrokenRuleText(): (
    input: IFormInput,
    rule: BrokenRule,
    zone: null | string,
) => string {
    const { __, __n, locale } = useI18N();
    return useCallback(
        (input, rule, zone) => {
            const { messages, rules, type } = input;
            const own = Object.hasOwn(messages, rule)
                ? messages[rule as keyof typeof messages]
                : undefined;
            if (own) return formText(own, locale?.code);

            const code = locale?.luxonCode ?? 'en-US';
            const bound = (value: number | string | undefined) => {
                if (typeof value === 'number') return writeNumber(value, code);
                if (value === 'today') return __('today');
                if (value === 'now') return __('now');
                const at = (
                    type === 'datetime'
                        ? DateTime.fromISO(value ?? '', {
                              zone: zone ?? 'utc',
                          })
                        : DateTime.fromISO(value ?? '')
                ).setLocale(code);
                return (
                    at.toLocaleString(
                        type === 'date'
                            ? DateTime.DATE_MED
                            : type === 'time'
                              ? DateTime.TIME_SIMPLE
                              : DateTime.DATETIME_MED,
                    ) ?? ''
                );
            };
            const isMoment = type !== 'number';
            switch (rule) {
                case 'bot_access':
                    return __('The bot can’t see this item. Choose another.');
                case 'format':
                    switch (type) {
                        case 'email':
                            return __('Enter an email address.');
                        case 'number':
                            return __('Enter a number.');
                        case 'phone':
                            return __(
                                'Enter a phone number with its country code, such as +33 6 12 34 56 78.',
                            );
                        case 'url':
                            return __(
                                'Enter a web address that starts with https:// or http://.',
                            );
                        default:
                            return __('This value isn’t valid.');
                    }
                case 'max':
                    return isMoment
                        ? __('Choose %s or before.', bound(rules.max))
                        : __('Enter %s or less.', bound(rules.max));
                case 'max_items':
                    return __n(
                        'Choose %d item at most.',
                        'Choose %d items at most.',
                        rules.maxItems ?? 200,
                        rules.maxItems ?? 200,
                    );
                case 'max_length':
                    return __n(
                        'Enter %d character at most.',
                        'Enter %d characters at most.',
                        rules.maxLength ?? 16_000,
                        rules.maxLength ?? 16_000,
                    );
                case 'min':
                    return isMoment
                        ? __('Choose %s or after.', bound(rules.min))
                        : __('Enter %s or more.', bound(rules.min));
                case 'min_items':
                    return __n(
                        'Choose at least %d item.',
                        'Choose at least %d items.',
                        rules.minItems ?? 1,
                        rules.minItems ?? 1,
                    );
                case 'min_length':
                    return __n(
                        'Enter at least %d character.',
                        'Enter at least %d characters.',
                        rules.minLength ?? 1,
                        rules.minLength ?? 1,
                    );
                case 'not_found':
                    return __('This item isn’t available. Choose another.');
                case 'required':
                    return type === 'checkbox'
                        ? __('Tick this box to continue.')
                        : __('This field is required.');
                case 'step':
                    return typeof rules.min === 'number'
                        ? __(
                              'Enter a multiple of %1$s, counted from %2$s.',
                              bound(rules.step),
                              bound(rules.min),
                          )
                        : __('Enter a multiple of %s.', bound(rules.step));
                default:
                    return __('This value isn’t valid.');
            }
        },
        [__, __n, locale],
    );
}
