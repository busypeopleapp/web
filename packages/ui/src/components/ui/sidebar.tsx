import * as React from 'react';

import { Button } from '@busypeople/ui/components/button';
import { Separator } from '@busypeople/ui/components/separator';
import {
    Sheet,
    SheetContent,
    SheetDescription,
    SheetHeader,
    SheetTitle,
} from '@busypeople/ui/components/sheet';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import {
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger,
} from '@busypeople/ui/components/tooltip';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import SidebarContext, {
    type SidebarContextProps,
} from '@busypeople/ui/hooks/sidebar/context';
import useSidebar from '@busypeople/ui/hooks/sidebar/use';
import useStorage from '@busypeople/ui/hooks/storage/use';
import { useIsMobile } from '@busypeople/ui/hooks/use-mobile';
import { cn } from '@busypeople/ui/lib/utils';

import { cva, type VariantProps } from 'class-variance-authority';
import { PanelLeftIcon } from 'lucide-react';
import { Slot } from 'radix-ui';

/** Storage key prefix used to persist the sidebar state per breakpoint. */
const SIDEBAR_STORAGE_PREFIX = 'sidebar';

/** Tailwind breakpoints (ascending order). */
const BREAKPOINTS = [
    { key: 'xs', min: 0 },
    { key: 'sm', min: 640 },
    { key: 'md', min: 768 },
    { key: 'lg', min: 1024 },
    { key: 'xl', min: 1280 },
    { key: '2xl', min: 1536 },
] as const;

type BreakpointKey = (typeof BREAKPOINTS)[number]['key'];

/** Returns the current Tailwind breakpoint key based on window width. */
function getCurrentBreakpoint(): BreakpointKey {
    if (typeof window === 'undefined') return 'md';
    const width = window.innerWidth;
    let result: BreakpointKey = 'xs';
    for (const bp of BREAKPOINTS) {
        if (width >= bp.min) result = bp.key;
    }
    return result;
}

/** Hook that tracks the current Tailwind breakpoint reactively. */
function useBreakpoint(): BreakpointKey {
    const [bp, setBp] = React.useState<BreakpointKey>(getCurrentBreakpoint);

    React.useEffect(() => {
        const handler = () => setBp(getCurrentBreakpoint());
        window.addEventListener('resize', handler);
        return () => window.removeEventListener('resize', handler);
    }, []);

    return bp;
}

/** Returns the storage key for a given breakpoint. */
function sidebarStorageKey(bp: BreakpointKey): string {
    return `${SIDEBAR_STORAGE_PREFIX}-${bp}`;
}
/** Default sidebar width on desktop. */
const SIDEBAR_WIDTH = '16rem';
/** Default sidebar width on mobile (rendered inside a Sheet). */
const SIDEBAR_WIDTH_MOBILE = '18rem';
/** Sidebar width when collapsed to icon-only mode. */
const SIDEBAR_WIDTH_ICON = '3rem';
/** Keyboard shortcut key (combined with Cmd/Ctrl) to toggle the sidebar. */
const SIDEBAR_KEYBOARD_SHORTCUT = 'b';

/**
 * Context provider for the sidebar.
 *
 * Manages expanded/collapsed state, mobile sheet visibility, and
 * persists the current state to a cookie. Registers a Cmd/Ctrl+B
 * keyboard shortcut to toggle the sidebar.
 *
 * @param defaultOpen - Initial open state (defaults to `true`).
 * @param open - Controlled open state.
 * @param onOpenChange - Callback when the open state changes.
 */
function SidebarProvider({
    children,
    className,
    defaultOpen = true,
    onOpenChange: setOpenProp,
    open: openProp,
    style,
    ...props
}: React.ComponentProps<'div'> & {
    defaultOpen?: boolean;
    open?: boolean;
    onOpenChange?: (open: boolean) => void;
}): React.JSX.Element {
    const isMobile: boolean = useIsMobile();
    const breakpoint = useBreakpoint();
    const store = useStorage();
    const { getLogger } = useLogger();
    const [openMobile, setOpenMobile] = React.useState(false);

    const storageKey = sidebarStorageKey(breakpoint);

    // Internal state of the sidebar, initialized from storage for the current breakpoint.
    const [_open, _setOpen] = React.useState(() =>
        store.getOrDefault<boolean>(storageKey, defaultOpen),
    );

    // Sync internal state when breakpoint changes (storageKey changes).
    React.useEffect(() => {
        _setOpen(store.getOrDefault<boolean>(storageKey, defaultOpen));
    }, [storageKey, store, defaultOpen]);

    const open = openProp ?? _open;
    const setOpen = React.useCallback(
        (value: boolean | ((value: boolean) => boolean)) => {
            const openState = typeof value === 'function' ? value(open) : value;
            getLogger('@busypeople/ui/components/sidebar:setOpen').debug(
                openState ? 'expanding sidebar' : 'collapsing sidebar',
                { breakpoint },
            );
            if (setOpenProp) {
                setOpenProp(openState);
            } else {
                _setOpen(openState);
            }

            store.set(storageKey, openState, null);
        },
        [breakpoint, getLogger, setOpenProp, open, store, storageKey],
    );

    // Helper to toggle the sidebar.
    const toggleSidebar = React.useCallback((): void => {
        if (isMobile) {
            setOpenMobile((open) => !open);
        } else {
            setOpen((open) => !open);
        }
    }, [isMobile, setOpen, setOpenMobile]);

    // Adds a keyboard shortcut to toggle the sidebar.
    React.useEffect(() => {
        const handleKeyDown = (event: KeyboardEvent) => {
            if (
                event.key === SIDEBAR_KEYBOARD_SHORTCUT &&
                (event.metaKey || event.ctrlKey)
            ) {
                event.preventDefault();
                toggleSidebar();
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [toggleSidebar]);

    // We add a state so that we can do data-state="expanded" or "collapsed".
    // This makes it easier to style the sidebar with Tailwind classes.
    const state = open ? 'expanded' : 'collapsed';

    const contextValue = React.useMemo<SidebarContextProps>(
        () => ({
            isMobile,
            open,
            openMobile,
            setOpen,
            setOpenMobile,
            state,
            toggleSidebar,
        }),
        [
            state,
            open,
            setOpen,
            isMobile,
            openMobile,
            setOpenMobile,
            toggleSidebar,
        ],
    );

    return (
        <SidebarContext.Provider value={contextValue}>
            <TooltipProvider delayDuration={0}>
                <div
                    className={cn(
                        'flex',
                        'group/sidebar-wrapper',
                        'h-svh',
                        'has-data-[variant=inset]:bg-sidebar',
                        'overflow-hidden',
                        'w-full',

                        className,
                    )}
                    data-slot="sidebar-wrapper"
                    style={
                        {
                            '--sidebar-width': SIDEBAR_WIDTH,
                            '--sidebar-width-icon': SIDEBAR_WIDTH_ICON,
                            ...style,
                        } as React.CSSProperties
                    }
                    {...props}
                >
                    {children}
                </div>
            </TooltipProvider>
        </SidebarContext.Provider>
    );
}

/**
 * Main sidebar panel. Renders as a fixed side panel on desktop and as
 * a `Sheet` overlay on mobile.
 *
 * @param side - Which side the sidebar appears on (`'left'` | `'right'`).
 * @param variant - Visual variant (`'sidebar'` | `'floating'` | `'inset'`).
 * @param collapsible - Collapse behaviour (`'offcanvas'` | `'icon'` | `'none'`).
 */
function Sidebar({
    children,
    className,
    collapsible = 'offcanvas',
    side = 'left',
    variant = 'sidebar',
    ...props
}: React.ComponentProps<'div'> & {
    side?: 'left' | 'right';
    variant?: 'sidebar' | 'floating' | 'inset';
    collapsible?: 'offcanvas' | 'icon' | 'none';
}) {
    const { __ } = useI18N();
    const { isMobile, openMobile, setOpenMobile, state } = useSidebar();

    if (collapsible === 'none') {
        return (
            <div
                className={cn(
                    'bg-sidebar',
                    'flex',
                    'flex-col',
                    'h-full',
                    'text-sidebar-foreground',
                    'w-(--sidebar-width)',

                    className,
                )}
                data-slot="sidebar"
                {...props}
            >
                {children}
            </div>
        );
    }

    if (isMobile) {
        return (
            <Sheet open={openMobile} onOpenChange={setOpenMobile} {...props}>
                <SheetContent
                    className={cn(
                        '[&>button]:hidden',
                        'bg-sidebar',
                        'p-0',
                        'text-sidebar-foreground',
                        'w-(--sidebar-width)',
                    )}
                    data-mobile="true"
                    data-sidebar="sidebar"
                    data-slot="sidebar"
                    side={side}
                    style={
                        {
                            '--sidebar-width': SIDEBAR_WIDTH_MOBILE,
                        } as React.CSSProperties
                    }
                >
                    <SheetHeader className={cn('sr-only')}>
                        <SheetTitle>{__('Sidebar')}</SheetTitle>
                        <SheetDescription>
                            {__('Displays the mobile sidebar.')}
                        </SheetDescription>
                    </SheetHeader>
                    <div className={cn('flex', 'flex-col', 'h-full', 'w-full')}>
                        {children}
                    </div>
                </SheetContent>
            </Sheet>
        );
    }

    return (
        <div
            className={cn(
                'group',
                'hidden',
                'md:block',
                'peer',
                'text-sidebar-foreground',
            )}
            data-collapsible={state === 'collapsed' ? collapsible : ''}
            data-side={side}
            data-slot="sidebar"
            data-state={state}
            data-variant={variant}
        >
            {/* This is what handles the sidebar gap on desktop */}
            <div
                className={cn(
                    'bg-transparent',
                    'duration-300',
                    'ease-in-out',
                    'group-data-[collapsible=offcanvas]:w-0',
                    'group-data-[side=right]:rotate-180',
                    'relative',
                    'transition-[width]',
                    'w-(--sidebar-width)',

                    variant === 'floating' || variant === 'inset'
                        ? cn(
                              'group-data-[collapsible=icon]:w-[calc(var(--sidebar-width-icon)+(--spacing(4)))]',
                          )
                        : cn(
                              'group-data-[collapsible=icon]:w-(--sidebar-width-icon)',
                          ),
                )}
                data-slot="sidebar-gap"
            />
            <div
                className={cn(
                    'duration-300',
                    'ease-in-out',
                    'fixed',
                    'h-svh',
                    'hidden',
                    'inset-y-0',
                    'md:flex',
                    'transition-[left,right,width]',
                    'w-(--sidebar-width)',
                    'z-10',

                    side === 'left'
                        ? 'left-0 group-data-[collapsible=offcanvas]:-left-(--sidebar-width)'
                        : 'right-0 group-data-[collapsible=offcanvas]:-right-(--sidebar-width)',
                    variant === 'floating' || variant === 'inset'
                        ? 'p-2 group-data-[collapsible=icon]:w-[calc(var(--sidebar-width-icon)+(--spacing(4))+2px)]'
                        : 'group-data-[collapsible=icon]:w-(--sidebar-width-icon) group-data-[side=left]:border-r group-data-[side=right]:border-l',
                    className,
                )}
                data-slot="sidebar-container"
                {...props}
            >
                <div
                    className={cn(
                        'bg-sidebar',
                        'flex',
                        'flex-col',
                        'group-data-[variant=floating]:border',
                        'group-data-[variant=floating]:border-sidebar-border',
                        'group-data-[variant=floating]:rounded-lg',
                        'group-data-[variant=floating]:shadow-sm',
                        'h-full',
                        'w-full',
                    )}
                    data-sidebar="sidebar"
                    data-slot="sidebar-inner"
                >
                    {children}
                </div>
            </div>
        </div>
    );
}

/** Ghost icon button that toggles the sidebar when clicked. */
function SidebarTrigger({
    className,
    onClick,
    ...props
}: React.ComponentProps<typeof Button>) {
    const { __ } = useI18N();
    const { toggleSidebar } = useSidebar();

    return (
        <Button
            className={cn('size-7', className)}
            data-sidebar="trigger"
            data-slot="sidebar-trigger"
            size="icon"
            variant="ghost"
            onClick={(event) => {
                onClick?.(event);
                toggleSidebar();
            }}
            {...props}
        >
            <PanelLeftIcon />
            <span className={cn('sr-only')}>{__('Toggle Sidebar')}</span>
        </Button>
    );
}

/** Main content area that sits beside the sidebar and adjusts for the inset variant. */
function SidebarInset({ className, ...props }: React.ComponentProps<'main'>) {
    return (
        <main
            className={cn(
                'bg-background',
                'flex',
                'flex-1',
                'flex-col',
                'md:peer-data-[variant=inset]:m-2',
                'md:peer-data-[variant=inset]:ml-0',
                'md:peer-data-[variant=inset]:peer-data-[state=collapsed]:ml-2',
                'md:peer-data-[variant=inset]:rounded-xl',
                'md:peer-data-[variant=inset]:shadow-sm',
                'relative',
                'w-full',

                className,
            )}
            data-slot="sidebar-inset"
            {...props}
        />
    );
}

/** Top section of the sidebar, typically used for branding or a logo. */
function SidebarHeader({ className, ...props }: React.ComponentProps<'div'>) {
    return (
        <div
            className={cn(
                'flex',
                'flex-col',
                'gap-2',
                'p-2',

                className,
            )}
            data-sidebar="header"
            data-slot="sidebar-header"
            {...props}
        />
    );
}

/** Bottom section of the sidebar, typically used for user info or actions. */
function SidebarFooter({ className, ...props }: React.ComponentProps<'div'>) {
    return (
        <div
            className={cn(
                'flex',
                'flex-col',
                'gap-2',
                'p-2',

                className,
            )}
            data-sidebar="footer"
            data-slot="sidebar-footer"
            {...props}
        />
    );
}

/** Horizontal divider styled for the sidebar theme. */
function SidebarSeparator({
    className,
    ...props
}: React.ComponentProps<typeof Separator>) {
    return (
        <Separator
            className={cn('mx-2 w-auto bg-sidebar-border', className)}
            data-sidebar="separator"
            data-slot="sidebar-separator"
            {...props}
        />
    );
}

/** Scrollable area between the header and footer that holds sidebar groups. */
function SidebarContent({ className, ...props }: React.ComponentProps<'div'>) {
    return (
        <div
            className={cn(
                'flex',
                'flex-1',
                'flex-col',
                'gap-2',
                'group-data-[collapsible=icon]:overflow-hidden',
                'min-h-0',
                'overflow-auto',

                className,
            )}
            data-sidebar="content"
            data-slot="sidebar-content"
            {...props}
        />
    );
}

/** Logical grouping container within the sidebar content area. */
function SidebarGroup({ className, ...props }: React.ComponentProps<'div'>) {
    return (
        <div
            className={cn(
                'flex',
                'flex-col',
                'min-w-0',
                'p-2',
                'relative',
                'w-full',

                className,
            )}
            data-sidebar="group"
            data-slot="sidebar-group"
            {...props}
        />
    );
}

/** Small label heading for a sidebar group. Hidden when collapsed to icon mode. */
function SidebarGroupLabel({
    asChild = false,
    className,
    ...props
}: React.ComponentProps<'div'> & { asChild?: boolean }) {
    const Comp = asChild ? Slot.Root : 'div';

    return (
        <Comp
            className={cn(
                '[&>svg]:shrink-0',
                '[&>svg]:size-4',
                'duration-200',
                'ease-linear',
                'flex',
                'focus-visible:ring-2',
                'font-medium',
                'group-data-[collapsible=icon]:-mt-8',
                'group-data-[collapsible=icon]:opacity-0',
                'h-8',
                'items-center',
                'outline-hidden',
                'px-2',
                'ring-sidebar-ring',
                'rounded-md',
                'shrink-0',
                'text-sidebar-foreground/70',
                'text-xs',
                'transition-[margin,opacity]',

                className,
            )}
            data-sidebar="group-label"
            data-slot="sidebar-group-label"
            {...props}
        />
    );
}

/** Wrapper for the content inside a sidebar group. */
function SidebarGroupContent({
    className,
    ...props
}: React.ComponentProps<'div'>) {
    return (
        <div
            className={cn('w-full text-sm', className)}
            data-sidebar="group-content"
            data-slot="sidebar-group-content"
            {...props}
        />
    );
}

/** Navigation list (`ul`) for sidebar menu items. */
function SidebarMenu({ className, ...props }: React.ComponentProps<'ul'>) {
    return (
        <ul
            className={cn(
                'flex',
                'flex-col',
                'gap-1',
                'min-w-0',
                'w-full',

                className,
            )}
            data-sidebar="menu"
            data-slot="sidebar-menu"
            {...props}
        />
    );
}

/** Individual menu item (`li`) inside a SidebarMenu. */
function SidebarMenuItem({ className, ...props }: React.ComponentProps<'li'>) {
    return (
        <li
            className={cn('group/menu-item relative', className)}
            data-sidebar="menu-item"
            data-slot="sidebar-menu-item"
            {...props}
        />
    );
}

const sidebarMenuButtonVariants = cva(
    [
        '[&>span:last-child]:truncate',
        '[&>svg]:shrink-0',
        '[&>svg]:size-4',
        'active:bg-sidebar-accent',
        'active:text-sidebar-accent-foreground',
        'aria-disabled:opacity-50',
        'aria-disabled:pointer-events-none',
        'data-[active=true]:bg-sidebar-accent',
        'data-[active=true]:font-medium',
        'data-[active=true]:text-sidebar-accent-foreground',
        'data-[state=open]:hover:bg-sidebar-accent',
        'data-[state=open]:hover:text-sidebar-accent-foreground',
        'disabled:opacity-50',
        'disabled:pointer-events-none',
        'flex',
        'focus-visible:ring-2',
        'gap-2',
        'group-data-[collapsible=icon]:p-2!',
        'group-data-[collapsible=icon]:size-8!',
        'group-has-data-[sidebar=menu-action]/menu-item:pr-8',
        'hover:bg-sidebar-accent',
        'hover:text-sidebar-accent-foreground',
        'items-center',
        'outline-hidden',
        'overflow-hidden',
        'p-2',
        'peer/menu-button',
        'ring-sidebar-ring',
        'rounded-md',
        'text-left',
        'text-sm',
        'transition-[width,height,padding]',
        'w-full',
    ],
    {
        defaultVariants: {
            size: 'default',
            variant: 'default',
        },
        variants: {
            size: {
                default: 'h-8 text-sm',
                lg: 'h-12 text-sm group-data-[collapsible=icon]:p-0!',
                sm: 'h-7 text-xs',
            },
            variant: {
                default:
                    'hover:bg-sidebar-accent hover:text-sidebar-accent-foreground',
                outline: cn(
                    'bg-background',
                    'hover:bg-sidebar-accent',
                    'hover:shadow-[0_0_0_1px_hsl(var(--sidebar-accent))]',
                    'hover:text-sidebar-accent-foreground',
                    'shadow-[0_0_0_1px_hsl(var(--sidebar-border))]',
                ),
            },
        },
    },
);

/**
 * Interactive button rendered inside a SidebarMenuItem.
 *
 * Supports size and variant CVA variants, an active indicator,
 * and an optional tooltip shown when the sidebar is collapsed.
 *
 * @param isActive - Marks the item as currently active.
 * @param tooltip - Tooltip content shown when the sidebar is in icon-collapsed mode.
 * @param size - Button height variant: "default", "sm", or "lg".
 * @param variant - Visual variant: "default" or "outline".
 */
function SidebarMenuButton({
    asChild = false,
    className,
    isActive = false,
    size = 'default',
    tooltip,
    variant = 'default',
    ...props
}: React.ComponentProps<'button'> & {
    asChild?: boolean;
    isActive?: boolean;
    tooltip?: string | React.ComponentProps<typeof TooltipContent>;
} & VariantProps<typeof sidebarMenuButtonVariants>) {
    const Comp = asChild ? Slot.Root : 'button';
    const { isMobile, state } = useSidebar();

    const button = (
        <Comp
            className={cn(
                sidebarMenuButtonVariants({ size, variant }),
                className,
            )}
            data-active={isActive}
            data-sidebar="menu-button"
            data-size={size}
            data-slot="sidebar-menu-button"
            {...props}
        />
    );

    if (!tooltip) {
        return button;
    }

    if (typeof tooltip === 'string') {
        tooltip = {
            children: tooltip,
        };
    }

    return (
        <Tooltip>
            <TooltipTrigger asChild>{button}</TooltipTrigger>
            <TooltipContent
                align="center"
                hidden={state !== 'collapsed' || isMobile}
                side="right"
                {...tooltip}
            />
        </Tooltip>
    );
}

/** Badge displayed to the right of a menu button (e.g. notification count). */
function SidebarMenuBadge({
    className,
    ...props
}: React.ComponentProps<'div'>) {
    return (
        <div
            className={cn(
                'absolute',
                'flex',
                'font-medium',
                'group-data-[collapsible=icon]:hidden',
                'h-5',
                'items-center',
                'justify-center',
                'min-w-5',
                'peer-data-[active=true]/menu-button:text-sidebar-accent-foreground',
                'peer-data-[size=default]/menu-button:top-1.5',
                'peer-data-[size=lg]/menu-button:top-2.5',
                'peer-data-[size=sm]/menu-button:top-1',
                'peer-hover/menu-button:text-sidebar-accent-foreground',
                'pointer-events-none',
                'px-1',
                'right-1',
                'rounded-md',
                'select-none',
                'tabular-nums',
                'text-sidebar-foreground',
                'text-xs',

                className,
            )}
            data-sidebar="menu-badge"
            data-slot="sidebar-menu-badge"
            {...props}
        />
    );
}

/**
 * Loading placeholder for a sidebar menu item.
 *
 * @param showIcon - Whether to show an icon skeleton alongside the text skeleton.
 */
function SidebarMenuSkeleton({
    className,
    showIcon = false,
    ...props
}: React.ComponentProps<'div'> & {
    showIcon?: boolean;
}) {
    // Random width between 50 to 90%.
    const width = React.useMemo(() => {
        // eslint-disable-next-line react-hooks/purity
        return `${Math.floor(Math.random() * 40) + 50}%`;
    }, []);

    return (
        <div
            className={cn(
                'flex',
                'gap-2',
                'h-8',
                'items-center',
                'px-2',
                'rounded-md',

                className,
            )}
            data-sidebar="menu-skeleton"
            data-slot="sidebar-menu-skeleton"
            {...props}
        >
            {showIcon && (
                <Skeleton
                    className={cn('size-4', 'rounded-md')}
                    data-sidebar="menu-skeleton-icon"
                />
            )}
            <Skeleton
                className={cn('h-4', 'max-w-(--skeleton-width)', 'flex-1')}
                data-sidebar="menu-skeleton-text"
                style={
                    {
                        '--skeleton-width': width,
                    } as React.CSSProperties
                }
            />
        </div>
    );
}

/** Nested sub-menu list with a left border, hidden in icon mode. */
function SidebarMenuSub({ className, ...props }: React.ComponentProps<'ul'>) {
    return (
        <ul
            className={cn(
                'border-l',
                'border-sidebar-border',
                'flex',
                'flex-col',
                'gap-1',
                'group-data-[collapsible=icon]:hidden',
                'min-w-0',
                'mx-3.5',
                'px-2.5',
                'py-0.5',
                'translate-x-px',

                className,
            )}
            data-sidebar="menu-sub"
            data-slot="sidebar-menu-sub"
            {...props}
        />
    );
}

/** List item inside a SidebarMenuSub. */
function SidebarMenuSubItem({
    className,
    ...props
}: React.ComponentProps<'li'>) {
    return (
        <li
            className={cn('group/menu-sub-item relative', className)}
            data-sidebar="menu-sub-item"
            data-slot="sidebar-menu-sub-item"
            {...props}
        />
    );
}

/**
 * Interactive button rendered inside a SidebarMenuSubItem.
 *
 * @param isActive - Marks the sub-item as currently active.
 * @param size - Text size: "sm" or "md".
 */
function SidebarMenuSubButton({
    asChild = false,
    className,
    isActive = false,
    size = 'md',
    ...props
}: React.ComponentProps<'a'> & {
    asChild?: boolean;
    size?: 'sm' | 'md';
    isActive?: boolean;
}) {
    const Comp = asChild ? Slot.Root : 'a';

    return (
        <Comp
            className={cn(
                '-translate-x-px',
                '[&>span:last-child]:truncate',
                '[&>svg]:shrink-0',
                '[&>svg]:size-4',
                '[&>svg]:text-sidebar-accent-foreground',
                'active:bg-sidebar-accent',
                'active:text-sidebar-accent-foreground',
                'aria-disabled:opacity-50',
                'aria-disabled:pointer-events-none',
                'data-[active=true]:bg-sidebar-accent',
                'data-[active=true]:text-sidebar-accent-foreground',
                'disabled:opacity-50',
                'disabled:pointer-events-none',
                'flex',
                'focus-visible:ring-2',
                'gap-2',
                'group-data-[collapsible=icon]:hidden',
                'h-7',
                'hover:bg-sidebar-accent',
                'hover:text-sidebar-accent-foreground',
                'items-center',
                'min-w-0',
                'outline-hidden',
                'overflow-hidden',
                'px-2',
                'ring-sidebar-ring',
                'rounded-md',
                'text-sidebar-foreground',

                size === 'sm' && 'text-xs',
                size === 'md' && 'text-sm',
                className,
            )}
            data-active={isActive}
            data-sidebar="menu-sub-button"
            data-size={size}
            data-slot="sidebar-menu-sub-button"
            {...props}
        />
    );
}

export {
    Sidebar,
    SidebarContent,
    SidebarFooter,
    SidebarGroup,
    SidebarGroupContent,
    SidebarGroupLabel,
    SidebarHeader,
    SidebarInset,
    SidebarMenu,
    SidebarMenuBadge,
    SidebarMenuButton,
    SidebarMenuItem,
    SidebarMenuSkeleton,
    SidebarMenuSub,
    SidebarMenuSubButton,
    SidebarMenuSubItem,
    SidebarProvider,
    SidebarSeparator,
    SidebarTrigger,
};
