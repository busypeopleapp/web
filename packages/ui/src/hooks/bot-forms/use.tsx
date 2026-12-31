import React from 'react';

import BotFormsContext from '@busypeople/ui/hooks/bot-forms/context';

/** Opens the forms of bots' buttons, in the nearest `BotFormsProvider`. */
const useBotForms = () => React.useContext(BotFormsContext);
export default useBotForms;
