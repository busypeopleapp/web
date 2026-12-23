import { formatBytes } from '@busypeople/lib/numbers/format';
import { Button } from '@busypeople/ui/components/button';
import type { IUpload } from '@busypeople/ui/hooks/chats/use-uploads';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import usePublicSettings from '@busypeople/ui/hooks/public-settings/use';
import useWorkspaceSettings from '@busypeople/ui/hooks/workspace-settings/use';
import { cn } from '@busypeople/ui/lib/utils';

import { FileIcon, X } from 'lucide-react';

/**
 * The files added to a message being written: each with its progress, or
 * why it can't be attached, and a × to take it out.
 */
function ChatUploads({
    onRemove,
    uploads,
}: {
    onRemove: (key: string) => void;
    uploads: IUpload[];
}) {
    const { __ } = useI18N();
    const { chats: limits } = useWorkspaceSettings();
    const maxSize = Number(
        usePublicSettings().get('files.max_upload_size') ?? 0,
    );
    if (uploads.length === 0) return null;

    const why = (upload: IUpload): string => {
        switch (upload.failure) {
            case 'too-many':
                return __(
                    'At most %d files per message.',
                    limits.messageMaxFiles,
                );
            case 'too-large':
                return maxSize > 0
                    ? __('Too large: at most %s.', formatBytes(maxSize))
                    : __('Too large.');
            case 'type':
                return __('This type of file isn’t allowed.');
            case 'no-storage':
                return __('This workspace has no storage for files.');
            case 'quota':
                return __('The workspace reached its plan’s storage limit.');
            default:
                return __('The upload failed.');
        }
    };

    return (
        <ul
            aria-label={__('Files to send')}
            className={cn('flex', 'flex-wrap', 'gap-2')}
            data-slot="chat-uploads"
        >
            {uploads.map((upload) => (
                <li
                    className={cn(
                        'border',
                        'flex',
                        'gap-2',
                        'items-center',
                        'max-w-64',
                        'overflow-hidden',
                        'pl-2',
                        'relative',
                        'rounded-md',

                        upload.status === 'failed' && 'border-destructive/60',
                    )}
                    data-status={upload.status}
                    key={upload.key}
                >
                    {upload.status === 'uploading' && (
                        <span
                            aria-hidden
                            className={cn(
                                'absolute',
                                'bg-primary/10',
                                'inset-y-0',
                                'left-0',
                                'transition-[width]',
                            )}
                            style={{ width: `${upload.progress * 100}%` }}
                        />
                    )}
                    <FileIcon
                        className={cn(
                            'relative',
                            'shrink-0',
                            'size-4',
                            'text-muted-foreground',
                        )}
                    />
                    <div
                        className={cn(
                            'flex',
                            'flex-col',
                            'min-w-0',
                            'py-1',
                            'relative',
                        )}
                    >
                        <span className={cn('text-xs', 'truncate')}>
                            {upload.name}
                        </span>
                        <span
                            className={cn(
                                'text-[11px]',
                                upload.status === 'failed'
                                    ? 'text-destructive'
                                    : 'text-muted-foreground',
                            )}
                            role={
                                upload.status === 'failed' ? 'alert' : undefined
                            }
                        >
                            {upload.status === 'failed'
                                ? why(upload)
                                : upload.status === 'uploading'
                                  ? __(
                                        'Uploading… %d%%',
                                        Math.round(upload.progress * 100),
                                    )
                                  : formatBytes(upload.size)}
                        </span>
                    </div>
                    <Button
                        aria-label={__('Remove %s', upload.name)}
                        className={cn('relative', 'shrink-0')}
                        size="icon-xs"
                        title={__('Remove')}
                        type="button"
                        variant="ghost"
                        onClick={() => onRemove(upload.key)}
                    >
                        <X />
                    </Button>
                </li>
            ))}
        </ul>
    );
}

export { ChatUploads };
