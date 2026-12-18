import * as React from 'react';

import { isRecentAuthRequiredError } from '@busypeople/lib/error/service.error';
import { ReauthDialog } from '@busypeople/ui/components/reauth-dialog';

/**
 * Runs actions that need a recent sign-in (changing the second factors):
 * one refused with `RecentAuthRequired` opens the dialog that asks the user
 * to confirm it is them, then runs again. Render `dialog` once.
 *
 * `run` resolves with the action's result, or `undefined` when the user
 * cancelled; other errors are thrown.
 */
export default function useRecentAuth() {
    const [open, setOpen] = React.useState(false);
    const pending = React.useRef<((ok: boolean) => void) | null>(null);

    const settle = (ok: boolean) => {
        pending.current?.(ok);
        pending.current = null;
    };

    const run = React.useCallback(
        async <T,>(action: () => Promise<T>): Promise<T | undefined> => {
            try {
                return await action();
            } catch (err) {
                if (!isRecentAuthRequiredError(err)) throw err;
                const ok = await new Promise<boolean>((resolve) => {
                    pending.current = resolve;
                    setOpen(true);
                });
                if (!ok) return undefined;
                return action();
            }
        },
        [],
    );

    const dialog = (
        <ReauthDialog
            open={open}
            onConfirmed={() => settle(true)}
            onOpenChange={(next) => {
                setOpen(next);
                if (!next) settle(false);
            }}
        />
    );

    return { dialog, run };
}
