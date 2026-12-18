import { useContext } from 'react';

import { HeaderContext } from '@busypeople/ui/hooks/header/context';

/** The pages' header choice (compact or full), the same on every page. */
export default function useHeader() {
    return useContext(HeaderContext);
}
