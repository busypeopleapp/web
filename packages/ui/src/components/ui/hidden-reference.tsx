import type { ReactNode } from 'react';

import type { ReferenceKind } from '@busypeople/lib/documents/references';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

import { Lock } from 'lucide-react';

/**
 * An item a document refers to, for a reader who may know nothing of it
 * (or when it comes without its item): only what it is.
 *
 * @param kind - Null: not known here.
 */
function HiddenReference({ kind }: { kind: null | ReferenceKind }) {
    const { __p } = useI18N();
    const label = () => {
        switch (kind) {
            case 'document':
                return __p('mention', 'A page');
            case 'event':
                return __p('mention', 'An event');
            case 'file':
                return __p('mention', 'A file');
            case 'folder':
                return __p('mention', 'A folder');
            case 'group':
                return __p('mention', 'A group');
            case 'member':
                return __p('mention', 'A member');
            case 'message':
                return __p('mention', 'A message');
            case 'project':
                return __p('mention', 'A project');
            case 'task':
                return __p('mention', 'A task');
            default:
                return __p('mention', 'A mention');
        }
    };
    return (
        <span
            className={cn(
                'align-baseline',
                'bg-muted',
                'inline-flex',
                'items-center',
                'px-2',
                'py-0.5',
                'rounded-full',
                'text-muted-foreground',
                'text-xs',
            )}
            data-slot="hidden-reference"
        >
            {label()}
        </span>
    );
}

/** What a quote, card or widget says when its item can't be shown. */
function UnavailableReference({ children }: { children: ReactNode }) {
    return (
        <p
            className={cn(
                'flex',
                'gap-2',
                'items-center',
                'text-muted-foreground',
                'text-sm',
            )}
        >
            <Lock aria-hidden className={cn('shrink-0', 'size-4')} />
            {children}
        </p>
    );
}

export { HiddenReference, UnavailableReference };
