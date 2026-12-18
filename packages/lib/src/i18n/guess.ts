import {
    isNullOrUndefined,
    isNullOrUndefinedOrEmptyString,
} from '@busypeople/lib/assertions/empty';
import defaultLocale from '@busypeople/locales/en_US';
import type { ILocale } from '@busypeople/locales/types/locale';

/**
 * Tries to get the best matching locale from a list of available locales using
 * the browser preferred language is available.
 * @param available - List of available locales.
 * @param preferred - If specified, this locale code is preferred over browser settings.
 */
export default function guessLocale(
    available: ILocale[],
    preferred?: string,
): ILocale {
    if (available.length === 0) {
        return defaultLocale;
    }

    if (!isNullOrUndefinedOrEmptyString(preferred)) {
        for (const locale of available) {
            if (locale.code.toLowerCase() === preferred.toLowerCase()) {
                return locale;
            }
        }
    }

    if (isNullOrUndefined(window) || isNullOrUndefined(window.navigator)) {
        return defaultLocale;
    }

    // Get the browser languages
    const nav = window.navigator;
    const languages =
        nav.languages && nav.languages.length
            ? nav.languages
            : [nav.language || 'en'];

    for (const lang of languages) {
        let country = '';
        const parts = lang.toLowerCase().split(/[-_]/);
        const language = parts[0];

        if (parts.length > 1) {
            // Remove any ".UTF-8" suffix
            country = parts[1].replace(/\..*$/, '');
        }
        // try to find full match
        for (const locale of available) {
            if (locale.code.toLowerCase() === `${language}_${country}`) {
                return locale;
            }
        }
        // try to find only language match
        for (const locale of available) {
            const p = locale.code.toLowerCase().split('_');
            if (p[0] === language) {
                return locale;
            }
        }
    }
    return defaultLocale;
}
