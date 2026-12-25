import type { CallnodesNodeOutput } from '@busypeople/server/client/api';
import { Badge } from '@busypeople/ui/components/badge';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

const HEALTH_LOOK: Record<CallnodesNodeOutput['health'], string> = {
    down: cn('bg-warning/10', 'text-warning'),
    lost: cn('bg-destructive/10', 'text-destructive'),
    registered: cn('bg-muted', 'text-muted-foreground'),
    up: cn('bg-success/10', 'text-success'),
};

/** What the server sees of a node, and whether an admin is draining it. */
export function NodeBadges({ node }: { node: CallnodesNodeOutput }) {
    const { __p } = useI18N();
    const health = {
        down: __p('call-node-health', 'Down'),
        lost: __p('call-node-health', 'Lost'),
        registered: __p('call-node-health', 'Never connected'),
        up: __p('call-node-health', 'Up'),
    }[node.health];
    return (
        <span className={cn('flex', 'flex-wrap', 'gap-1')}>
            <Badge
                className={cn(HEALTH_LOOK[node.health])}
                data-slot="node-health"
                variant="secondary"
            >
                {health}
            </Badge>
            {node.state === 'draining' && (
                <Badge data-slot="node-state" variant="outline">
                    {__p('call-node-state', 'Draining')}
                </Badge>
            )}
        </span>
    );
}
