// Jed has no types of its own: its declaration comes with this file, for the
// packages that install @busypeople/lib from npm.
// eslint-disable-next-line @typescript-eslint/triple-slash-reference -- an ambient declaration can't be imported.
/// <reference path="../types/jed.d.ts" />
import { isNullOrUndefined } from '@busypeople/lib/assertions/empty';
import type { ILocale, IMessage } from '@busypeople/locales/types/locale';

import Jed from 'jed';
import { md5 } from 'js-md5';
import { sprintf } from 'sprintf-js';

/**
 * Gettext interface.
 */
export default class Gettext {
    private messages: Map<string, IMessage> = new Map();
    private pluralIndex: (n: number) => number;

    /**
     * Constructor.
     * @param locale        - Locale to create gettext for.
     */
    public constructor(locale: ILocale) {
        this.pluralIndex = Jed.PF.compile(
            `nplurals=${locale.pluralForms}; plural=(${locale.pluralDefinition});`,
        );
        this.parseMessages(locale.messages);
    }

    /* eslint-disable @typescript-eslint/no-explicit-any */
    /**
     * Get a translated message.
     * @param msgid         - Message to translate.
     * @param vars          - Optional variables for sprintf.
     */
    _(msgID: string, ...vars: any[]): string {
        return this.Get(msgID, ...vars);
    }

    /**
     * Returns the translated string with printf format.
     * @param msgid         - Message to translate.
     * @param vars          - Optional variables for sprintf.
     */
    Get(msgID: string, ...args: any[]): string {
        return this.formatMessage(
            undefined, // domain
            undefined, // context
            msgID,
            undefined, // plural
            undefined, // n
            ...args,
        );
    }

    /**
     * Returns the translated string with printf format with a context.
     * @param context       - Context.
     * @param msgid         - Message to translate.
     * @param vars          - Optional variables for sprintf.
     */
    GetC(context: string, msgID: string, ...args: any[]): string {
        return this.formatMessage(
            undefined, // domain
            context, // context
            msgID,
            undefined, // plural
            undefined, // n
            ...args,
        );
    }

    /**
     * Returns the pluralized translated string with printf format with a context.
     * @param context       - Context.
     * @param msgid         - Message to translate.
     * @param msgIDPlural   - Message to translate, for plural.
     * @param vars          - Optional variables for sprintf.
     */
    GetCN(
        context: string,
        msgID: string,
        msgIDPlural: string,
        n: number,
        ...args: any[]
    ): string {
        return this.formatMessage(
            undefined, // domain
            context, // context
            msgID,
            msgIDPlural, // plural
            n, // n
            ...args,
        );
    }
    /**
     * Returns the pluralized translated string with printf format for a given domain.
     * @param domain        - Domain.
     * @param msgid         - Message to translate.
     * @param vars          - Optional variables for sprintf.
     */
    GetD(domain: string, msgID: string, ...args: any[]): string {
        return this.formatMessage(
            domain, // domain
            undefined, // context
            msgID,
            undefined, // plural
            undefined, // n
            ...args,
        );
    }
    /**
     * Returns the translated string with printf format with a context, for a given domain.
     * @param domain        - Domain.
     * @param context       - Context.
     * @param msgid         - Message to translate.
     * @param vars          - Optional variables for sprintf.
     */
    GetDC(
        domain: string,
        context: string,
        msgID: string,
        ...args: any[]
    ): string {
        return this.formatMessage(
            domain, // domain
            context, // context
            msgID,
            undefined, // plural
            undefined, // n
            ...args,
        );
    }
    /**
     * Returns the pluralized translated string with printf format for a given domain.
     * @param domain        - Domain.
     * @param context       - Context.
     * @param msgid         - Message to translate.
     * @param msgIDPlural   - Message to translate, for plural.
     * @param vars          - Optional variables for sprintf.
     */
    GetDCN(
        domain: string,
        context: string,
        msgID: string,
        msgIDPlural: string,
        n: number,
        ...args: any[]
    ): string {
        return this.formatMessage(
            domain, // domain
            context, // context
            msgID,
            msgIDPlural, // plural
            n, // n
            ...args,
        );
    }
    /**
     * Returns the pluralized translated string with printf format for a given domain.
     * @param domain        - Domain.
     * @param msgid         - Message to translate.
     * @param msgIDPlural   - Message to translate, for plural.
     * @param vars          - Optional variables for sprintf.
     */
    GetDN(
        domain: string,
        msgID: string,
        msgIDPlural: string,
        n: number,
        ...args: any[]
    ): string {
        return this.formatMessage(
            domain, // domain
            undefined, // context
            msgID,
            msgIDPlural, // plural
            n, // n
            ...args,
        );
    }
    /**
     * Returns the pluralized translated string with printf format.
     * @param msgid         - Message to translate.
     * @param msgIDPlural   - Message to translate, for plural.
     * @param vars          - Optional variables for sprintf.
     */
    GetN(
        msgID: string,
        msgIDPlural: string,
        n: number,
        ...args: any[]
    ): string {
        return this.formatMessage(
            undefined, // domain
            undefined, // context
            msgID,
            msgIDPlural, // plural
            n, // n
            ...args,
        );
    }

    private formatMessage(
        domain: string | undefined,
        context: string | undefined,
        message: string,
        messagePlural: string | undefined,
        n: number | undefined,
        ...args: any[]
    ): string {
        let msg: IMessage = {
            context,
            domain,
            message,
            messagePlural,
            translations: [],
        };
        const hash = this.getMessageHash(msg);

        if (this.messages.has(hash)) {
            msg = this.messages.get(hash)!;
        }
        return sprintf(this.pickTranslation(msg, n), ...args);
    }
    /* eslint-enable @typescript-eslint/no-explicit-any */

    private getMessageHash(msg: IMessage): string {
        return md5(
            [
                msg.domain || '',
                msg.context || '',
                msg.message,
                msg.messagePlural || '',
            ].join('|||'),
        );
    }

    private parseMessages(message: IMessage[]): void {
        this.messages = message.reduce((map, msg) => {
            map.set(this.getMessageHash(msg), msg);
            return map;
        }, new Map<string, IMessage>());
    }

    private pickTranslation(msg: IMessage, n?: number): string {
        let idx = 0;

        if (!isNullOrUndefined(msg.messagePlural) && !isNullOrUndefined(n)) {
            idx = this.pluralIndex(n);
            if (idx < 0) {
                idx = 0;
            }
        }
        if (msg.translations.length > idx && msg.translations[idx] != '') {
            return msg.translations[idx];
        }
        if (
            !isNullOrUndefined(n) &&
            n != 1 &&
            !isNullOrUndefined(msg.messagePlural)
        ) {
            return msg.messagePlural;
        }
        return msg.message;
    }
}
