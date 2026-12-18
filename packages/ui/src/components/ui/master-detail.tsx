import * as React from 'react';

import {
    Dialog,
    DialogContent,
    DialogTitle,
} from '@busypeople/ui/components/dialog';
import { cn } from '@busypeople/ui/lib/utils';

/** What the list and the detail can do with the detail's place. */
export interface IMasterDetailApi {
    /** Closes the detail's popup (narrow); nothing side by side. */
    close: () => void;
    /** Opens the detail in a popup (narrow); nothing side by side. */
    open: () => void;
    /** The detail is beside the list (else in a popup). */
    sideBySide: boolean;
}

interface IMasterDetailProps {
    /** The item shown (an inspector, a form); null: `empty` instead. */
    detail: (api: IMasterDetailApi) => React.ReactNode;
    /** Names the popup, for assistive technologies. */
    detailLabel: string;
    /** Beside the list, while nothing is shown. */
    empty: React.ReactNode;
    /** The list (its own card): picking an item calls `open`. */
    list: (api: IMasterDetailApi) => React.ReactNode;
    /** Controls the popup (a "new" button outside the list opens it). */
    onPopupChange?: (open: boolean) => void;
    /** The popup is open (narrow only); with `onPopupChange`. */
    popup?: boolean;
    /** Room, in pixels, from which the detail sits beside the list. */
    sideBySideFrom?: number;
    /** Room, in pixels, from which the detail gets wider. */
    wideFrom?: number;
}

/** The width an element has, followed as it changes. */
function useWidth(ref: React.RefObject<HTMLElement | null>) {
    const [width, setWidth] = React.useState<null | number>(null);
    React.useEffect(() => {
        const el = ref.current;
        if (!el) return;
        const observer = new ResizeObserver(([entry]) =>
            setWidth(entry.contentRect.width),
        );
        observer.observe(el);
        return () => observer.disconnect();
    }, [ref]);
    return width;
}

/**
 * A list and the item picked in it. With room (a sidebar open takes some),
 * the item sits beside the list and stays in view while the list scrolls
 * the page; else it opens in a popup when picked.
 */
export function MasterDetail({
    detail,
    detailLabel,
    empty,
    list,
    onPopupChange,
    popup: popupProp,
    sideBySideFrom = 1000,
    wideFrom = 1300,
}: IMasterDetailProps) {
    const root = React.useRef<HTMLDivElement>(null);
    const width = useWidth(root);
    const sideBySide = width === null || width >= sideBySideFrom;
    const [popupState, setPopupState] = React.useState(false);
    const popup = popupProp ?? popupState;
    const setPopup = onPopupChange ?? setPopupState;
    const api: IMasterDetailApi = {
        close: () => setPopup(false),
        open: () => {
            if (!sideBySide) setPopup(true);
        },
        sideBySide,
    };
    const shown = detail(api);

    return (
        <div
            className={cn(
                'flex-1',
                'gap-4',
                'grid',
                'min-h-0',

                sideBySide &&
                    (width !== null && width >= wideFrom
                        ? 'grid-cols-[minmax(0,1fr)_minmax(0,32rem)]'
                        : 'grid-cols-[minmax(0,1fr)_minmax(0,26rem)]'),
            )}
            data-side-by-side={sideBySide || undefined}
            data-slot="master-detail"
            ref={root}
        >
            {list(api)}
            {sideBySide ? (
                <div
                    className={cn(
                        'bg-card',
                        'border',
                        'max-h-[calc(100dvh-2rem)]',
                        'overflow-y-auto',
                        'rounded-xl',
                        'self-start',
                        'sticky',
                        'top-4',
                    )}
                    data-slot="master-detail-detail"
                >
                    {shown ?? empty}
                </div>
            ) : (
                <Dialog open={popup && !!shown} onOpenChange={setPopup}>
                    <DialogContent
                        className={cn(
                            'max-h-[90dvh]',
                            'overflow-y-auto',
                            'p-0',
                            'sm:max-w-xl',
                        )}
                        data-slot="master-detail-popup"
                    >
                        <DialogTitle className={cn('sr-only')}>
                            {detailLabel}
                        </DialogTitle>
                        {shown}
                    </DialogContent>
                </Dialog>
            )}
        </div>
    );
}
