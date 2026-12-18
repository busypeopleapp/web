import * as React from 'react';

import type { GuestDecision, IGuestPage } from '@busypeople/lib/guests/client';
import { Button } from '@busypeople/ui/components/button';
import { GuestApproval } from '@busypeople/ui/components/guest-approval';
import {
    RichTextEditor,
    type RichTextEditorValue,
} from '@busypeople/ui/components/rich-text-editor';
import type { IGuestDecisionRefusal } from '@busypeople/ui/hooks/guests/use-page';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import HiddenReferencesProvider from '@busypeople/ui/hooks/references/hidden-provider';
import type { IRichTextEditorFiles } from '@busypeople/ui/lib/rich-text-files';
import { cn } from '@busypeople/ui/lib/utils';

import { RefreshCw } from 'lucide-react';
import { DateTime } from 'luxon';

interface IGuestPageProps {
    /** The page's own files. */
    files: IRichTextEditorFiles;
    /** A newer version was saved since this one was read. */
    newer: boolean;
    /** Decides on the version shown (see `GuestApproval`). */
    onDecide: (
        decision: GuestDecision,
        note: null | string,
    ) => Promise<IGuestDecisionRefusal | null>;
    /** Shows the newer version: whether it could be. */
    onShowNewer: () => Promise<boolean>;
    page: IGuestPage;
    /** The workspace's name. */
    workspace: string;
}

/** Nothing changes here. */
const ignore = () => undefined;

/**
 * A page read by someone outside the workspace: its text and its own files.
 * What it refers to in the workspace is only said to be there. A newer
 * version is offered, never put in place by itself.
 */
function GuestPage({
    files,
    newer,
    onDecide,
    onShowNewer,
    page,
    workspace,
}: IGuestPageProps) {
    const { __, locale } = useI18N();
    const heading = React.useRef<HTMLHeadingElement>(null);
    const [loading, setLoading] = React.useState(false);
    const [failed, setFailed] = React.useState(false);

    const showNewer = async () => {
        setLoading(true);
        setFailed(false);
        const done = await onShowNewer();
        setLoading(false);
        setFailed(!done);
        // The button is gone with the bar.
        if (done) heading.current?.focus();
    };

    return (
        <article
            className={cn(
                'bg-card',
                'border',
                'flex',
                'flex-col',
                'gap-4',
                'md:px-9',
                'md:py-12',
                'px-3',
                'py-6',
                'rounded-xl',
                'shadow-sm',
                'text-card-foreground',
            )}
            data-slot="guest-page"
            data-version={page.version}
        >
            <header className={cn('flex', 'flex-col', 'gap-1', 'px-3')}>
                <h1
                    className={cn(
                        'font-semibold',
                        'outline-none',
                        'text-2xl',
                        'wrap-anywhere',
                    )}
                    ref={heading}
                    tabIndex={-1}
                >
                    {page.name || __('Untitled')}
                </h1>
                <p className={cn('text-muted-foreground', 'text-sm')}>
                    {__(
                        '%s, version of %s',
                        workspace,
                        DateTime.fromISO(page.saved_at)
                            .setLocale(locale.luxonCode)
                            .toLocaleString(DateTime.DATETIME_MED),
                    )}
                </p>
            </header>
            {/* Always there: said when it fills in. */}
            <div
                className={cn('empty:hidden', 'sticky', 'top-14', 'z-20')}
                role="status"
            >
                {newer && (
                    <div
                        className={cn(
                            'bg-background',
                            'border',
                            'flex',
                            'flex-wrap',
                            'gap-2',
                            'items-center',
                            'justify-between',
                            'px-3',
                            'py-2',
                            'rounded-md',
                            'shadow-sm',
                            'text-sm',
                        )}
                        data-slot="guest-page-newer"
                    >
                        <span>
                            {failed
                                ? __(
                                      'The newer version could not be loaded. Please try again.',
                                  )
                                : __('A newer version of this page exists.')}
                        </span>
                        <Button
                            disabled={loading}
                            size="sm"
                            type="button"
                            variant="outline"
                            onClick={() => void showNewer()}
                        >
                            <RefreshCw />
                            {__('Show the newer version')}
                        </Button>
                    </div>
                )}
            </div>
            <HiddenReferencesProvider>
                <RichTextEditor
                    className={cn(
                        'border-0',
                        'dark:bg-transparent',
                        'focus-within:ring-0',
                        'shadow-none',
                    )}
                    files={files}
                    // A new editor for each version shown.
                    key={page.version}
                    profile="page"
                    readOnly
                    value={page.content as RichTextEditorValue}
                    onChange={ignore}
                />
            </HiddenReferencesProvider>
            <GuestApproval page={page} onDecide={onDecide} />
        </article>
    );
}

export { GuestPage, type IGuestPageProps };
