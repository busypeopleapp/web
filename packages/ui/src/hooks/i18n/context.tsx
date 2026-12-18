import React from 'react';

import type { ILocale } from '@busypeople/locales/types/locale';
import defaultValue from '@busypeople/ui/hooks/i18n/default';

/* eslint-disable @typescript-eslint/no-explicit-any */
export type GetFunc = (msgID: string, ...vars: any[]) => string;
export type GetNFunc = (
    msgID: string,
    msgIDPlural: string,
    n: number,
    ...args: any[]
) => string;
export type GetPFunc = (
    context: string,
    msgID: string,
    ...args: any[]
) => string;
export type GetNPFunc = (
    context: string,
    msgID: string,
    msgIDPlural: string,
    n: number,
    ...args: any[]
) => string;
export type GetDFunc = (
    domain: string,
    msgID: string,
    ...args: any[]
) => string;
export type GetDPFunc = (
    domain: string,
    context: string,
    msgID: string,
    ...args: any[]
) => string;
export type GetDNFunc = (
    domain: string,
    msgID: string,
    msgIDPlural: string,
    n: number,
    ...args: any[]
) => string;
export type GetDNPFunc = (
    domain: string,
    context: string,
    msgID: string,
    msgIDPlural: string,
    n: number,
    ...args: any[]
) => string;
/* eslint-enable @typescript-eslint/no-explicit-any */

// eslint-disable-next-line @typescript-eslint/naming-convention
export interface I18NContextValue {
    /**
     * Returns the translated string with printf format.
     * @param msgid         - Message to translate.
     * @param vars          - Optional variables for sprintf.
     */
    __: GetFunc;
    /**
     * Returns the pluralized translated string with printf format for a given domain.
     * @param domain        - Domain.
     * @param msgid         - Message to translate.
     * @param vars          - Optional variables for sprintf.
     */
    __d: GetDFunc;
    /**
     * Returns the pluralized translated string with printf format for a given domain.
     * @param domain        - Domain.
     * @param msgid         - Message to translate.
     * @param msgIDPlural   - Message to translate, for plural.
     * @param vars          - Optional variables for sprintf.
     */
    __dn: GetDNFunc;
    /**
     * Returns the pluralized translated string with printf format for a given domain and context.
     * @param domain        - Domain.
     * @param context       - Context.
     * @param msgid         - Message to translate.
     * @param msgIDPlural   - Message to translate, for plural.
     * @param vars          - Optional variables for sprintf.
     */
    __dnp: GetDNPFunc;
    /**
     * Returns the translated string with printf format with a context, for a given domain and context.
     * @param domain        - Domain.
     * @param context       - Context.
     * @param msgid         - Message to translate.
     * @param vars          - Optional variables for sprintf.
     */
    __dp: GetDPFunc;
    /**
     * Returns the pluralized translated string with printf format.
     * @param msgid         - Message to translate.
     * @param msgIDPlural   - Message to translate, for plural.
     * @param vars          - Optional variables for sprintf.
     */
    __n: GetNFunc;
    /**
     * Returns the pluralized translated string with printf format for a given context.
     * @param context       - Context.
     * @param msgid         - Message to translate.
     * @param msgIDPlural   - Message to translate, for plural.
     * @param vars          - Optional variables for sprintf.
     */
    __np: GetNPFunc;
    /**
     * Returns the pluralized translated string with printf format for a given context.
     * @param context       - Context.
     * @param msgid         - Message to translate.
     * @param vars          - Optional variables for sprintf.
     */
    __p: GetPFunc;
    /**
     * Returns the pluralized translated string with printf format for a given domain.
     * @param domain        - Domain.
     * @param msgid         - Message to translate.
     * @param vars          - Optional variables for sprintf.
     */
    dgettext: GetDFunc;
    /**
     * Returns the pluralized translated string with printf format for a given domain.
     * @param domain        - Domain.
     * @param msgid         - Message to translate.
     * @param msgIDPlural   - Message to translate, for plural.
     * @param vars          - Optional variables for sprintf.
     */
    dngettext: GetDNFunc;

    /**
     * Returns the pluralized translated string with printf format for a given domain.
     * @param domain        - Domain.
     * @param context       - Context.
     * @param msgid         - Message to translate.
     * @param msgIDPlural   - Message to translate, for plural.
     * @param vars          - Optional variables for sprintf.
     */
    dnpgettext: GetDNPFunc;
    /**
     * Returns the translated string with printf format with a context, for a given domain.
     * @param domain        - Domain.
     * @param context       - Context.
     * @param msgid         - Message to translate.
     * @param vars          - Optional variables for sprintf.
     */
    dpgettext: GetDPFunc;
    /**
     * Returns the translated string with printf format.
     * @param msgid         - Message to translate.
     * @param vars          - Optional variables for sprintf.
     */
    gettext: GetFunc;
    /**
     * Current locale.
     */
    locale: ILocale;
    /**
     * Available locales.
     */
    locales: ILocale[];
    /**
     * Returns the pluralized translated string with printf format.
     * @param msgid         - Message to translate.
     * @param msgIDPlural   - Message to translate, for plural.
     * @param vars          - Optional variables for sprintf.
     */
    ngettext: GetNFunc;

    /**
     * Returns the pluralized translated string with printf format for a given domain.
     * @param domain        - Domain.
     * @param msgid         - Message to translate.
     * @param msgIDPlural   - Message to translate, for plural.
     * @param vars          - Optional variables for sprintf.
     */
    npgettext: GetNPFunc;
    /**
     * Returns the pluralized translated string with printf format for a given domain.
     * @param domain        - Domain.
     * @param msgid         - Message to translate.
     * @param vars          - Optional variables for sprintf.
     */
    pgettext: GetPFunc;

    /**
     * Changes current locale.
     * @param localeCode - ILocale code to change to.
     */
    setLocale: (localeCode: string) => void;
}

const I18NContext = React.createContext<I18NContextValue>(defaultValue);
I18NContext.displayName = '@busypeople/ui/i18n';
export default I18NContext;
