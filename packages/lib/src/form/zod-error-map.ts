import type Gettext from '@busypeople/lib/i18n/gettext';

import type { core } from 'zod';

/** The translation methods the error map uses, from a Gettext instance. */
export type IZodErrorMapGettext = Pick<Gettext, '_' | 'GetN'>;

const isEmpty = (input: unknown): boolean =>
    input === undefined || input === null || input === '';

/**
 * Builds a Zod error map that translates the messages of every built-in
 * check, for `z.config({ localeError })`. The I18NProvider installs it for
 * the current locale. A message written in a schema still wins, and custom
 * refinements without a message get a generic one.
 *
 * Takes the Gettext instance (not the `__` functions of useI18N) so the
 * string extractor finds the messages: it reads `gettext._()` and
 * `gettext.GetN()` calls in files that import Gettext.
 *
 * @param gettext - The Gettext instance of the current locale.
 * @returns The error map.
 */
export function createZodErrorMap(
    gettext: IZodErrorMapGettext,
): core.$ZodErrorMap {
    return (issue) => {
        switch (issue.code) {
            case 'invalid_type':
                if (isEmpty(issue.input)) {
                    return gettext._('This field is required.');
                }
                if (issue.expected === 'number' || issue.expected === 'int') {
                    return gettext._('Enter a number.');
                }
                if (issue.expected === 'date') {
                    return gettext._('Enter a valid date.');
                }
                return gettext._('This value is not valid.');

            case 'too_small': {
                const min = Number(issue.minimum);
                if (issue.origin === 'string') {
                    if (min <= 1 && isEmpty(issue.input)) {
                        return gettext._('This field is required.');
                    }
                    if (issue.exact) {
                        return gettext.GetN(
                            'Must be exactly %d character.',
                            'Must be exactly %d characters.',
                            min,
                            min,
                        );
                    }
                    return gettext.GetN(
                        'Must be at least %d character.',
                        'Must be at least %d characters.',
                        min,
                        min,
                    );
                }
                if (issue.origin === 'array' || issue.origin === 'set') {
                    return gettext.GetN(
                        'Select at least %d item.',
                        'Select at least %d items.',
                        min,
                        min,
                    );
                }
                if (issue.origin === 'date') {
                    return gettext._('This date is too early.');
                }
                return issue.inclusive
                    ? gettext._(
                          'Must be greater than or equal to %s.',
                          String(min),
                      )
                    : gettext._('Must be greater than %s.', String(min));
            }

            case 'too_big': {
                const max = Number(issue.maximum);
                if (issue.origin === 'string') {
                    if (issue.exact) {
                        return gettext.GetN(
                            'Must be exactly %d character.',
                            'Must be exactly %d characters.',
                            max,
                            max,
                        );
                    }
                    return gettext.GetN(
                        'Must be at most %d character.',
                        'Must be at most %d characters.',
                        max,
                        max,
                    );
                }
                if (issue.origin === 'array' || issue.origin === 'set') {
                    return gettext.GetN(
                        'Select at most %d item.',
                        'Select at most %d items.',
                        max,
                        max,
                    );
                }
                if (issue.origin === 'date') {
                    return gettext._('This date is too late.');
                }
                return issue.inclusive
                    ? gettext._(
                          'Must be less than or equal to %s.',
                          String(max),
                      )
                    : gettext._('Must be less than %s.', String(max));
            }

            case 'invalid_format':
                switch (issue.format) {
                    case 'email':
                        return gettext._('Enter a valid email address.');
                    case 'url':
                        return gettext._('Enter a valid URL.');
                    case 'date':
                    case 'datetime':
                    case 'time':
                        return gettext._('Enter a valid date.');
                    default:
                        return gettext._('This value has an invalid format.');
                }

            case 'not_multiple_of':
                return gettext._(
                    'Must be a multiple of %s.',
                    String(issue.divisor),
                );

            case 'invalid_value':
                return gettext._('Select one of the available options.');

            default:
                return gettext._('This value is not valid.');
        }
    };
}
