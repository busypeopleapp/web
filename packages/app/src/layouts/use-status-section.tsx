import * as React from 'react';

import { describeError } from '@busypeople/lib/error/describe';
import {
    type ChosenStatus,
    chosenStatus,
} from '@busypeople/lib/realtime/presence';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAuth from '@busypeople/ui/hooks/auth/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useRealtime from '@busypeople/ui/hooks/realtime/use';
import usePresence from '@busypeople/ui/hooks/realtime/use-presence';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import useWorkspaceState from '@busypeople/ui/hooks/workspace/use-state';
import type { INavSection } from '@busypeople/ui/layout/dashboard';
import { cn } from '@busypeople/ui/lib/utils';

import { Circle } from 'lucide-react';

type Status = ChosenStatus;
type Icon = React.ComponentType<React.SVGProps<SVGSVGElement>>;

// A filled dot of a status's colour.
const dot = (color: string): Icon =>
    function StatusIcon({ className, ...props }) {
        return <Circle className={cn(className, color)} {...props} />;
    };

const ICONS: Record<Status, Icon> = {
    away: dot(cn('fill-amber-500', 'text-amber-500')),
    dnd: dot(cn('fill-red-500', 'text-red-500')),
    online: dot(cn('fill-emerald-500', 'text-emerald-500')),
};

/**
 * The user's status, in the settings menu: online, away or do not disturb,
 * the chosen one ticked. Away because they are idle everywhere (`auto`) is
 * not a choice: the chosen status stays ticked, any input brings them
 * back. Shown to their workspaces' members; hidden while
 * realtime is off (presence is unknown then), and in a read-only
 * workspace (setting it is a write there).
 */
export function useStatusSection(): INavSection | null {
    const { __, __p } = useI18N();
    const { user } = useAuth();
    const { realtime: api } = useAPI();
    const { workspace } = useWorkspace();
    const { readOnly } = useWorkspaceState();
    const { status: socket } = useRealtime();
    const { getLogger } = useLogger();
    const me = user?.id;
    const known = chosenStatus(usePresence(me ? [me] : [])[me ?? '']);
    // Chosen here, until the server says otherwise.
    const [chosen, setChosen] = React.useState<Status | null>(null);
    React.useEffect(() => setChosen(null), [/* effect dep */ known]);

    if (socket === 'unavailable' || !me || !workspace || readOnly) return null;
    const current: Status = chosen ?? known;

    const choose = (status: Status) => {
        setChosen(status);
        api.realtimePresencePut({ status }).catch((err: unknown) => {
            setChosen(null);
            getLogger('@busypeople/app/layouts:status').warn(
                'failed to set the status',
                describeError(err),
            );
        });
    };

    const labels: Record<Status, string> = {
        away: __('Away'),
        dnd: __('Do not disturb'),
        online: __('Online'),
    };
    return {
        items: (['online', 'away', 'dnd'] as const).map((status) => ({
            badge: status === current ? '✓' : undefined,
            icon: ICONS[status],
            key: `status-${status}`,
            label: labels[status],
            onClick: () => choose(status),
        })),
        title: __p('navigation-settings', 'Status'),
    };
}
