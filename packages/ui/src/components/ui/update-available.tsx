import { Button } from '@busypeople/ui/components/button';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

import { RefreshCw } from 'lucide-react';

/** The page loaded again: the new version's files. */
const reloadPage = () => window.location.reload();

interface IUpdateAvailableButtonProps {
    className?: string;
    /** Loads the page again (tests). */
    onReload?: () => void;
}

/**
 * Shown in the rail once a new version is deployed: a click loads the page
 * again, which gets it. Not done on its own: a draft being written would
 * be lost.
 */
function UpdateAvailableButton({
    className,
    onReload = reloadPage,
}: IUpdateAvailableButtonProps) {
    const { __ } = useI18N();
    const label = __(
        'A new version of BusyPeople is available. Reload the page to get it.',
    );
    return (
        <Button
            aria-label={label}
            className={cn('relative', 'text-primary', className)}
            data-slot="update-available"
            size="icon"
            title={label}
            variant="ghost"
            onClick={onReload}
        >
            <RefreshCw className={cn('size-4')} />
            <span
                className={cn(
                    'absolute',
                    'bg-primary',
                    'right-1.5',
                    'rounded-full',
                    'size-2',
                    'top-1.5',
                )}
            />
        </Button>
    );
}

export { type IUpdateAvailableButtonProps, UpdateAvailableButton };
