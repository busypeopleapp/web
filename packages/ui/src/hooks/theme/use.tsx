import { useContext } from 'react';

import { ThemeContext } from '@busypeople/ui/hooks/theme/context';

export function useTheme() {
    const ctx = useContext(ThemeContext);
    if (!ctx) {
        throw new Error(
            'useTheme: no theme here: put a ThemeProvider around, or give BusypeopleProvider its theme',
        );
    }
    return ctx;
}
