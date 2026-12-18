import type * as React from 'react';

import ReferencesContext from '@busypeople/ui/hooks/references/context';
import defaultValue from '@busypeople/ui/hooks/references/default';

const HIDDEN = { ...defaultValue, hidden: true };

/**
 * Around a document read from outside the workspace: the members, tasks,
 * events... it refers to show as neutral placeholders, without any request.
 */
const HiddenReferencesProvider = ({ children }: React.PropsWithChildren) => (
    <ReferencesContext.Provider value={HIDDEN}>
        {children}
    </ReferencesContext.Provider>
);

export default HiddenReferencesProvider;
