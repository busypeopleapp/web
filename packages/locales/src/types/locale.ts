/** Valid duration unit keys accepted by luxon Duration. */
export type DurationUnit =
    | 'days'
    | 'hours'
    | 'milliseconds'
    | 'minutes'
    | 'seconds';

/**
 * ILocale holds a locale.
 */
export interface ILocale {
    code: string; // The unique code of the locale
    country: string; // The ISO 3166-1 country code of the locale
    dateFnsLocale?: import('date-fns').Locale; // date-fns locale for calendar/date formatting
    durationUnits: Record<string, DurationUnit>; // Maps localized unit aliases to duration keys (e.g. "heure" → "hours")
    flag: string; // The unicode flag of the locale.
    language: string; // The ISO 639-1 language code of the locale
    localizedName: string; // The name of the locale localized
    luxonCode: string; // The BCP 47 locale tag for luxon (e.g. "fr-FR")
    messages: IMessage[]; // Translated messages of the locale
    name: string; // The name of the locale in american english
    pluralDefinition: string; // The gettext notation of the plural definitions (eg: "n>1")
    pluralForms: number; // The number of forms for pluralization
}

/**
 * Message holds a localized message.
 */
export interface IMessage {
    context?: string; // The context of the message
    domain?: string; // The domain of the message
    message: string; // The message to be localized
    messagePlural?: string; // The plural message to be localized
    translations: string[]; // The translated messages, containing n plural forms, for the instance
}
