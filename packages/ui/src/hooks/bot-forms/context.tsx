import React from 'react';

/** The button of a bot's message that opens a form. */
export interface IBotFormButton {
    /** The bot, as its message shows it. */
    bot: { id: string; logo_url: null | string };
    chatId: string;
    /** The first form, as sent; absent: the integration is asked for it. */
    form?: unknown;
    /** Names the button in its message. */
    key: string;
    messageId: string;
    /** The bot's name. */
    name: string;
    /** Where the focus goes after the form, if the button is gone. */
    returnTo?: () => HTMLElement | null;
}

export interface IBotFormsValue {
    /**
     * Opens the form of a button in a window over the page, where the user
     * left it when they are filling it in.
     */
    open: (button: IBotFormButton) => void;
}

const BotFormsContext = React.createContext<IBotFormsValue>({
    open: () => undefined,
});
BotFormsContext.displayName = '@busypeople/ui/bot-forms';

export default BotFormsContext;
