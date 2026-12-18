import React, { useCallback, useEffect, useMemo, useState } from 'react';

import useLogger from '@busypeople/ui/hooks/logger/use';
import useStorage from '@busypeople/ui/hooks/storage/use';
import {
    type Theme,
    ThemeContext,
    STORAGE_KEY,
    applyTheme,
} from '@busypeople/ui/hooks/theme/context';

export interface IThemeProviderProps {
    /**
     * Default theme when no stored preference exists.
     *
     * @defaultValue 'system'
     */
    defaultTheme?: Theme;
}

/**
 * Provides theme context to the application.
 *
 * @remarks Requires {@link StorageProvider} in the component tree.
 */
export function ThemeProvider({
    children,
    defaultTheme = 'system',
}: React.PropsWithChildren<IThemeProviderProps>) {
    const store = useStorage();
    const { getLogger } = useLogger();

    const [theme, setThemeState] = useState<Theme>(
        () => store.getOrDefault(STORAGE_KEY, defaultTheme) as Theme,
    );

    const setTheme = useCallback(
        (t: Theme) => {
            getLogger('@busypeople/ui/hooks/theme:setTheme').debug(
                'changing theme',
                { theme: t },
            );
            if (t === 'system') {
                store.delete(STORAGE_KEY);
            } else {
                store.set(STORAGE_KEY, t, null);
            }
            setThemeState(t);
        },
        [getLogger, store],
    );

    useEffect(() => {
        applyTheme(theme);

        if (theme !== 'system') return;

        const mq = window.matchMedia('(prefers-color-scheme: dark)');
        const handler = (event: MediaQueryListEvent) => {
            getLogger('@busypeople/ui/hooks/theme:useEffect').debug(
                'system color scheme changed',
                { dark: event.matches },
            );
            applyTheme('system');
        };
        mq.addEventListener('change', handler);
        return () => mq.removeEventListener('change', handler);
    }, [getLogger, theme]);

    const value = useMemo(() => ({ setTheme, theme }), [theme, setTheme]);

    return (
        <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
    );
}
