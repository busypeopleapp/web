import { createContext } from 'react';

export type Theme = 'light' | 'dark' | 'system';

export interface IThemeContextValue {
    setTheme: (theme: Theme) => void;
    theme: Theme;
}

export const ThemeContext = createContext<IThemeContextValue | undefined>(
    undefined,
);
ThemeContext.displayName = '@busypeople/ui/Theme';

export const STORAGE_KEY = 'ui-theme';

function getSystemTheme(): 'light' | 'dark' {
    return window.matchMedia('(prefers-color-scheme: dark)').matches
        ? 'dark'
        : 'light';
}

export function applyTheme(theme: Theme) {
    const resolved = theme === 'system' ? getSystemTheme() : theme;
    document.documentElement.classList.toggle('dark', resolved === 'dark');
}
