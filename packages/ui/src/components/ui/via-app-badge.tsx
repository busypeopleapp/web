import { useState } from 'react';

import { type IViaApp, viaAppLogoURL } from '@busypeople/lib/mcp/via-app';
import {
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger,
} from '@busypeople/ui/components/tooltip';
import useAPI from '@busypeople/ui/hooks/api/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useWorkspaceSettings from '@busypeople/ui/hooks/workspace-settings/use';
import { cn } from '@busypeople/ui/lib/utils';

import { Sparkles } from 'lucide-react';

interface IViaAppBadgeProps {
    className?: string;
    /**
     * Reached by keyboard, for its tooltip. Off inside a button or a link,
     * whose name then includes the app.
     *
     * @defaultValue true
     */
    focusable?: boolean;
    /**
     * What the app did: wrote the content, made its last change, or did
     * what an activity says ("Ada, with Claude, moved the task").
     *
     * @defaultValue 'written'
     */
    kind?: 'updated' | 'with' | 'written';
    /**
     * Also the app's name, next to its icon (in a sentence: an activity,
     * a version).
     */
    named?: boolean;
    /** The app the content came from; none: nothing is shown. */
    via?: IViaApp | null;
}

/**
 * The mark of content an AI app wrote through MCP, as a member: the app's
 * logo (a sparkle when it has none), with "Written with Claude" on hover.
 * Nothing when the content has no app, or when the workspace doesn't show
 * AI content (`mcp.show_ai_content`).
 */
function ViaAppBadge({
    className,
    focusable = true,
    kind = 'written',
    named,
    via,
}: IViaAppBadgeProps) {
    const { __ } = useI18N();
    const { serverURL } = useAPI();
    const { showAIContent } = useWorkspaceSettings();
    const logo = via ? viaAppLogoURL(via, serverURL) : undefined;
    // A logo that fails to load: the sparkle instead.
    const [failed, setFailed] = useState<string>();

    if (!via || !showAIContent) return null;
    const text =
        kind === 'updated'
            ? __('Updated with %s', via.name)
            : kind === 'with'
              ? __('With %s', via.name)
              : __('Written with %s', via.name);

    return (
        <TooltipProvider delayDuration={200}>
            <Tooltip>
                <TooltipTrigger asChild>
                    <span
                        aria-label={text}
                        className={cn(
                            'align-middle',
                            'gap-1',
                            'inline-flex',
                            'items-center',
                            'shrink-0',
                            'text-muted-foreground',
                            'text-xs',

                            className,
                        )}
                        data-kind={kind}
                        data-slot="via-app-badge"
                        role="img"
                        tabIndex={focusable ? 0 : undefined}
                    >
                        {logo && failed !== logo ? (
                            <img
                                alt=""
                                className={cn(
                                    'object-cover',
                                    'rounded-full',
                                    'size-3.5',
                                )}
                                src={logo}
                                onError={() => setFailed(logo)}
                            />
                        ) : (
                            <Sparkles aria-hidden className={cn('size-3.5')} />
                        )}
                        {named && <span aria-hidden>{via.name}</span>}
                    </span>
                </TooltipTrigger>
                <TooltipContent>{text}</TooltipContent>
            </Tooltip>
        </TooltipProvider>
    );
}

/**
 * The marks of content created and changed through apps (a task, an
 * event, a page): the app it was written with, and the one of its last
 * change when it's another app, or when no app wrote it.
 */
function ViaAppBadges({
    className,
    created,
    focusable,
    updated,
}: Pick<IViaAppBadgeProps, 'className' | 'focusable'> & {
    created?: IViaApp | null;
    updated?: IViaApp | null;
}) {
    const same =
        !!created &&
        !!updated &&
        created.name === updated.name &&
        created.id === updated.id;
    return (
        <>
            <ViaAppBadge
                className={className}
                focusable={focusable}
                via={created}
            />
            {!same && (
                <ViaAppBadge
                    className={className}
                    focusable={focusable}
                    kind="updated"
                    via={updated}
                />
            )}
        </>
    );
}

export { type IViaAppBadgeProps, ViaAppBadge, ViaAppBadges };
