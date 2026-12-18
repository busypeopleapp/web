import * as React from 'react';

import { cn } from '@busypeople/ui/lib/utils';

import { cva, type VariantProps } from 'class-variance-authority';
import { Tabs as TabsPrimitive } from 'radix-ui';

/**
 * A set of layered sections of content, displayed one at a time, built on
 * Radix UI's Tabs primitive.
 *
 * Use `value` and `onValueChange` to control the active tab (for example from
 * the URL), or `defaultValue` to let the component manage it.
 */
function Tabs({
    className,
    ...props
}: React.ComponentProps<typeof TabsPrimitive.Root>) {
    return (
        <TabsPrimitive.Root
            className={cn('flex', 'flex-col', 'gap-4', className)}
            data-slot="tabs"
            {...props}
        />
    );
}

/** Variant definitions for the TabsList component. */
const tabsListVariants = cva(
    [
        'group/tabs-list',
        'h-9',
        'inline-flex',
        'items-center',
        'text-muted-foreground',
    ],
    {
        defaultVariants: {
            variant: 'default',
        },
        variants: {
            variant: {
                // Pill-shaped segmented control.
                default: cn(
                    'bg-muted',
                    'justify-center',
                    'p-0.75',
                    'rounded-lg',
                    'w-fit',
                ),
                // Frosted pill bar: a translucent, blurred background; a
                // pill slides under the active tab (see TabsList).
                glass: cn(
                    'backdrop-blur-lg',
                    'backdrop-saturate-150',
                    'bg-white/55',
                    'border',
                    'border-white/75',
                    'dark:bg-white/6',
                    'dark:border-white/12',
                    'dark:shadow-[0_0_0_1px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.08),0_12px_32px_-14px_rgba(0,0,0,0.8)]',
                    'gap-0.5',
                    'h-auto',
                    'justify-start',
                    'max-w-full',
                    'overflow-x-auto',
                    'overflow-y-hidden',
                    'p-1',
                    'relative',
                    'rounded-full',
                    'scrollbar-none',
                    'shadow-[0_0_0_1px_rgba(24,24,27,0.08),inset_0_1px_0_rgba(255,255,255,0.9),0_10px_28px_-14px_rgba(24,24,27,0.35)]',
                    'w-fit',
                ),
                // Full-width row with a line below; the active tab is
                // underlined.
                line: cn('border-b', 'gap-4', 'justify-start', 'w-full'),
            },
        },
    },
);

/**
 * Keeps the glass variant's pill under the active tab: measures the active
 * trigger, and again when the active tab changes, a tab is added, removed or
 * resized, or the fonts load. The first placement doesn't animate, so the
 * pill only slides between tabs. An active tab outside a scrolled bar is
 * scrolled into view.
 */
function useTabIndicator(enabled: boolean) {
    const list = React.useRef<HTMLDivElement>(null);
    const indicator = React.useRef<HTMLSpanElement>(null);
    const [ready, setReady] = React.useState(false);

    React.useLayoutEffect(() => {
        const listEl = list.current;
        const pill = indicator.current;
        if (!enabled || !listEl || !pill) {
            return;
        }
        let active: HTMLElement | null = null;
        const place = () => {
            const current = listEl.querySelector<HTMLElement>(
                '[data-slot="tabs-trigger"][data-state="active"]',
            );
            pill.hidden = !current;
            if (!current) {
                active = null;
                return;
            }
            pill.style.width = `${current.offsetWidth}px`;
            pill.style.transform = `translateX(${current.offsetLeft}px)`;
            if (current !== active) {
                if (active) {
                    resize.unobserve(active);
                }
                resize.observe(current);
                // Scroll the bar, never the page, to show the active tab.
                const left = current.offsetLeft;
                const right = left + current.offsetWidth;
                if (left < listEl.scrollLeft) {
                    listEl.scrollTo({ left });
                } else if (right > listEl.scrollLeft + listEl.clientWidth) {
                    listEl.scrollTo({ left: right - listEl.clientWidth });
                }
                active = current;
            }
        };
        const resize = new ResizeObserver(place);
        resize.observe(listEl);
        const mutations = new MutationObserver(place);
        mutations.observe(listEl, {
            attributeFilter: ['data-state'],
            attributes: true,
            childList: true,
            subtree: true,
        });
        place();
        // The first placement is done: slide from now on.
        const frame = requestAnimationFrame(() => setReady(true));
        void document.fonts?.ready.then(place);
        return () => {
            cancelAnimationFrame(frame);
            resize.disconnect();
            mutations.disconnect();
        };
    }, [enabled]);

    return { indicator, list, ready };
}

/** How wide the fade on a scrolled bar's edges is. */
const EDGE_FADE = '1.5rem';

/**
 * Which edges of a scrolling bar have more beyond them (its scrollbar is
 * hidden): faded, so a tab cut at the edge reads as "more this way".
 */
function useScrollEdges(
    list: React.RefObject<HTMLDivElement | null>,
    enabled: boolean,
) {
    const [edges, setEdges] = React.useState({ end: false, start: false });
    React.useLayoutEffect(() => {
        const el = list.current;
        if (!enabled || !el) return;
        const read = () => {
            const start = el.scrollLeft > 1;
            const end = el.scrollLeft + el.clientWidth < el.scrollWidth - 1;
            setEdges((e) =>
                e.start === start && e.end === end ? e : { end, start },
            );
        };
        read();
        el.addEventListener('scroll', read, { passive: true });
        const resize = new ResizeObserver(read);
        resize.observe(el);
        return () => {
            el.removeEventListener('scroll', read);
            resize.disconnect();
        };
    }, [enabled, list]);
    return edges;
}

/** A mask fading the edges with more beyond them; none when both fit. */
function edgeMask(edges: { end: boolean; start: boolean }) {
    if (!edges.start && !edges.end) return undefined;
    const from = edges.start ? `transparent, black ${EDGE_FADE}` : 'black';
    const to = edges.end
        ? `black calc(100% - ${EDGE_FADE}), transparent`
        : 'black';
    const mask = `linear-gradient(to right, ${from}, ${to})`;
    return { maskImage: mask, WebkitMaskImage: mask };
}

/**
 * The row of {@link TabsTrigger} buttons. The `glass` variant is a frosted
 * pill bar whose active tab sits on a pill that slides from tab to tab (it
 * jumps instead when the user prefers reduced motion).
 *
 * @defaultValue variant — `'default'`
 */
function TabsList({
    children,
    className,
    variant,
    ...props
}: React.ComponentProps<typeof TabsPrimitive.List> &
    VariantProps<typeof tabsListVariants>) {
    const glass = variant === 'glass';
    const {
        indicator: indicatorRef,
        list: listRef,
        ready: sliding,
    } = useTabIndicator(glass);
    const edges = useScrollEdges(listRef, glass);

    return (
        <TabsPrimitive.List
            className={cn(tabsListVariants({ variant }), className)}
            data-slot="tabs-list"
            data-variant={variant ?? 'default'}
            ref={listRef}
            {...props}
            style={{ ...edgeMask(edges), ...props.style }}
        >
            {glass && (
                <span
                    aria-hidden
                    className={cn(
                        'absolute',
                        'bg-white',
                        'border',
                        'border-black/5',
                        'bottom-1',
                        'dark:bg-white/16',
                        'dark:border-white/28',
                        'dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.18),0_6px_16px_-8px_rgba(0,0,0,0.8)]',
                        'left-0',
                        'pointer-events-none',
                        'rounded-full',
                        'shadow-[0_1px_2px_rgba(24,24,27,0.08),0_6px_14px_-6px_rgba(24,24,27,0.25)]',
                        'top-1',

                        sliding && [
                            'duration-340',
                            'ease-[cubic-bezier(0.34,1.28,0.64,1)]',
                            'motion-reduce:transition-none',
                            'transition-[transform,width]',
                        ],
                    )}
                    data-slot="tabs-indicator"
                    ref={indicatorRef}
                />
            )}
            {children}
        </TabsPrimitive.List>
    );
}

/**
 * A button that activates its tab. Highlighted while its tab is active.
 */
function TabsTrigger({
    className,
    ...props
}: React.ComponentProps<typeof TabsPrimitive.Trigger>) {
    return (
        <TabsPrimitive.Trigger
            className={cn(
                "[&_svg:not([class*='size-'])]:size-4",
                '[&_svg]:pointer-events-none',
                '[&_svg]:shrink-0',
                'border',
                'border-transparent',
                'cursor-pointer',
                'data-[state=active]:bg-background',
                'data-[state=active]:shadow-sm',
                'data-[state=active]:text-foreground',
                'disabled:cursor-not-allowed',
                'disabled:opacity-50',
                'flex-1',
                'focus-visible:border-ring',
                'focus-visible:outline-none',
                'focus-visible:ring-[3px]',
                'focus-visible:ring-ring/50',
                'font-medium',
                'gap-1.5',
                'group-data-[variant=glass]/tabs-list:border-0',
                'group-data-[variant=glass]/tabs-list:data-[state=active]:bg-transparent',
                'group-data-[variant=glass]/tabs-list:data-[state=active]:shadow-none',
                'group-data-[variant=glass]/tabs-list:data-[state=active]:text-foreground',
                'group-data-[variant=glass]/tabs-list:flex-none',
                'group-data-[variant=glass]/tabs-list:h-8',
                'group-data-[variant=glass]/tabs-list:hover:text-foreground',
                'group-data-[variant=glass]/tabs-list:px-3.5',
                'group-data-[variant=glass]/tabs-list:relative',
                'group-data-[variant=glass]/tabs-list:rounded-full',
                'group-data-[variant=glass]/tabs-list:text-foreground/65',
                'group-data-[variant=line]/tabs-list:-mb-px',
                'group-data-[variant=line]/tabs-list:border-b-2',
                'group-data-[variant=line]/tabs-list:border-t-0',
                'group-data-[variant=line]/tabs-list:border-x-0',
                'group-data-[variant=line]/tabs-list:data-[state=active]:bg-transparent',
                'group-data-[variant=line]/tabs-list:data-[state=active]:border-b-foreground',
                'group-data-[variant=line]/tabs-list:data-[state=active]:shadow-none',
                'group-data-[variant=line]/tabs-list:flex-none',
                'group-data-[variant=line]/tabs-list:focus-visible:decoration-foreground/40',
                'group-data-[variant=line]/tabs-list:focus-visible:ring-0',
                'group-data-[variant=line]/tabs-list:focus-visible:underline',
                'group-data-[variant=line]/tabs-list:focus-visible:underline-offset-4',
                'group-data-[variant=line]/tabs-list:h-full',
                'group-data-[variant=line]/tabs-list:px-1',
                'group-data-[variant=line]/tabs-list:rounded-none',
                'h-[calc(100%-1px)]',
                'inline-flex',
                'items-center',
                'justify-center',
                'px-3',
                'py-1',
                'rounded-md',
                'text-sm',
                'transition-[color,box-shadow]',
                'whitespace-nowrap',

                className,
            )}
            data-slot="tabs-trigger"
            {...props}
        />
    );
}

/**
 * The content shown while its tab is active.
 */
function TabsContent({
    className,
    ...props
}: React.ComponentProps<typeof TabsPrimitive.Content>) {
    return (
        <TabsPrimitive.Content
            className={cn('flex-1', 'outline-none', className)}
            data-slot="tabs-content"
            {...props}
        />
    );
}

export { Tabs, TabsContent, TabsList, TabsTrigger };
