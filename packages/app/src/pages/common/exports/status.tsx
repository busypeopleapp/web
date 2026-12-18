import { type DataExport, exportStatus } from '@busypeople/lib/exports/exports';
import { formatBytes } from '@busypeople/lib/numbers/format';
import { formatDateTimeLocalized } from '@busypeople/lib/time/format';
import { DateTime } from '@busypeople/lib/time/types';
import { Badge } from '@busypeople/ui/components/badge';
import { Button } from '@busypeople/ui/components/button';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

import { Download, LoaderCircle } from 'lucide-react';

interface IExportStateProps {
    /** The export being downloaded, if any. */
    downloading: null | string;
    export: DataExport;
    onDownload: (e: DataExport) => void;
}

/**
 * Where an export is: being prepared, failed, or ready, with its size, how
 * long it can be downloaded, and its download button.
 */
export function ExportState({
    downloading,
    export: e,
    onDownload,
}: IExportStateProps) {
    const { __, __p, locale } = useI18N();
    const status = exportStatus(e);

    if (status === 'pending') {
        return (
            <span
                className={cn(
                    'flex',
                    'gap-1.5',
                    'items-center',
                    'text-muted-foreground',
                    'text-sm',
                )}
                data-slot="export-pending"
            >
                <LoaderCircle
                    aria-hidden
                    className={cn(
                        'animate-spin',
                        'motion-reduce:animate-none',
                        'size-4',
                    )}
                />
                {__('Being prepared…')}
            </span>
        );
    }

    if (status === 'failed') {
        return (
            <Badge data-slot="export-failed" variant="destructive">
                {__p('export', 'Failed')}
            </Badge>
        );
    }

    const until = e.expires_at
        ? formatDateTimeLocalized(e.expires_at, locale, DateTime.DATE_MED)
        : null;
    return (
        <span
            className={cn('flex', 'flex-wrap', 'gap-3', 'items-center')}
            data-slot="export-ready"
        >
            <span className={cn('text-muted-foreground', 'text-sm')}>
                {[
                    e.size_bytes != null ? formatBytes(e.size_bytes) : null,
                    // @gettext: %s is the date the archive expires
                    until ? __('until %s', until) : null,
                ]
                    .filter(Boolean)
                    .join(' · ')}
            </span>
            <Button
                disabled={downloading === e.id}
                size="sm"
                variant="outline"
                onClick={() => onDownload(e)}
            >
                <Download className={cn('size-4')} />
                {downloading === e.id
                    ? __('Downloading…')
                    : __p('export', 'Download')}
            </Button>
        </span>
    );
}
