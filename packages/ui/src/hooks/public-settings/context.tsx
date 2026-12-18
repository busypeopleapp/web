import React from 'react';

import type { SettingsPublicSettingOutput } from '@busypeople/server/client/api';

export interface IPublicSettingsContextValue {
    /**
     * Returns the value of a public setting by key, or `undefined` if not found.
     */
    get: (key: string) => string | undefined;
    /**
     * Whether the instance sends emails. Off: no email settings at all.
     * False until the server says otherwise.
     */
    mailingEnabled: boolean;
    /**
     * Whether the instance makes PDFs (a converter is set up). Off: no PDF
     * export. False until the server says otherwise.
     */
    pdfEnabled: boolean;
    /**
     * Whether the public settings have been loaded.
     */
    ready: boolean;
    /**
     * Whether the instance runs live updates. Off: no socket at all, poll
     * instead. True until the server says otherwise.
     */
    realtimeEnabled: boolean;
    /**
     * Reads them again (an instance admin changed one).
     */
    refresh: () => void;
    /**
     * The list of public settings.
     */
    settings: SettingsPublicSettingOutput[];
}

const PublicSettingsContext = React.createContext<IPublicSettingsContextValue>({
    get: () => undefined,
    mailingEnabled: false,
    pdfEnabled: false,
    ready: false,
    realtimeEnabled: true,
    refresh: () => undefined,
    settings: [],
});

PublicSettingsContext.displayName = '@busypeople/ui/public-settings';
export default PublicSettingsContext;
