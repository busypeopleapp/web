import * as React from 'react';

import { shortcutModifier } from '@busypeople/lib/keyboard/platform';
import BPLogo from '@busypeople/ui/components/bp-logo';
import { Button } from '@busypeople/ui/components/button';
import {
    Collapsible,
    CollapsibleContent,
    CollapsibleTrigger,
} from '@busypeople/ui/components/collapsible';
import {
    Drawer,
    DrawerContent,
    DrawerHeader,
    DrawerTitle,
} from '@busypeople/ui/components/drawer';
import { Kbd } from '@busypeople/ui/components/kbd';
import {
    type INavItemMark,
    MarkTooltip,
    NavItemLabel,
} from '@busypeople/ui/components/nav-item-label';
import { ScrollArea } from '@busypeople/ui/components/scroll-area';
import { Separator } from '@busypeople/ui/components/separator';
import {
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
    SidebarProvider,
    SidebarTrigger,
} from '@busypeople/ui/components/sidebar';
import { SidebarResizer } from '@busypeople/ui/components/sidebar-resizer';
import {
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger,
} from '@busypeople/ui/components/tooltip';
import DashboardContext, {
    type IDashboardAction,
    type IDashboardBreadcrumbItem,
    type IDashboardContextValue,
    type IDashboardView,
} from '@busypeople/ui/hooks/dashboard/context';
import {
    DashboardPanelContext,
    DashboardPanelSlotContext,
} from '@busypeople/ui/hooks/dashboard/panel-context';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useSidebar from '@busypeople/ui/hooks/sidebar/use';
import {
    loadSidebarWidth,
    saveSidebarWidth,
} from '@busypeople/ui/lib/sidebar-width';
import { cn } from '@busypeople/ui/lib/utils';

import { motion, useAnimationControls } from 'framer-motion';
import {
    BellOff,
    Check,
    ChevronRight,
    Ellipsis,
    Search,
    TriangleAlert,
} from 'lucide-react';
import { DropdownMenu } from 'radix-ui';

/** Component type used to render navigation links (defaults to `"a"`). */
export type LinkComponent = React.ElementType<React.ComponentPropsWithRef<'a'>>;

/** Single navigation link inside a module section. */
export interface INavItem {
    /**
     * Path prefix that marks the item active, when it differs from `href`.
     * For example a link to `/projects/1/kanban` that should stay active on
     * every `/projects/1…` page uses `activePrefix: '/projects/1'`.
     */
    activePrefix?: string;
    badge?: string;
    /** What the badge counts, in words: its tooltip. */
    badgeLabel?: string;
    /**
     * Something going on in it (a call): an icon after its label, its
     * value said to screen readers.
     */
    call?: {
        icon: React.ComponentType<React.SVGProps<SVGSVGElement>>;
        label: string;
    };
    /** Tints its icon (a calendar's colour), #rrggbb. */
    color?: string;
    /**
     * A dot after its label: something new but not counted (unread thread
     * replies). Its value is said to screen readers.
     */
    dot?: string;
    /**
     * A grey dot after its label, unless it's the item open: something
     * left unfinished in it (a message draft). Its value is said to
     * screen readers.
     */
    draft?: string;
    /**
     * Flashes the item (tinted, then back) each time it changes: a moment
     * something happened, such as a reaction.
     */
    flash?: number;
    href?: string;
    icon: React.ComponentType<React.SVGProps<SVGSVGElement>>;
    /** Tells items apart when labels repeat; `label` by default. */
    key?: string;
    label: string;
    /**
     * Actions on it, in a "⋯" menu at its end (shown on hover or focus):
     * rename, delete…
     */
    menu?: { destructive?: boolean; label: string; onSelect: () => void }[];
    /** Muted (a chat): dimmed, with an icon saying so. */
    muted?: boolean;
    onClick?: () => void;
    /** A toggle (showing a calendar): on or off, said as such. */
    pressed?: boolean;
    /** Shown after the label, such as a new reaction's emoji. */
    suffix?: string;
}

/** Group of related navigation items with an optional heading. */
export interface INavSection {
    /** Folded under its title until opened (needs a title). */
    collapsible?: boolean;
    /**
     * A count after its title (toggles on…), with what it counts in words
     * (its tooltip and accessible name).
     */
    count?: { label: string; value: number };
    /** What its items are for, under its title (a list of toggles…). */
    description?: string;
    items: INavItem[];
    title?: string;
    /** Where its title leads (a project group's page…); none: plain text. */
    titleHref?: string;
}

/** Top-level navigation module displayed in the icon rail. */
export interface INavModule {
    /**
     * Paths the module owns, even without an item for them (a chat not in
     * the list): the module opens there unless an item of another module
     * matches the path more closely.
     */
    activePrefix?: string;
    /** A dot on the rail icon: something new inside (unread chats…). */
    dot?: boolean;
    /**
     * Where its rail icon leads (the last page seen in it…); none: its
     * first item's link.
     */
    href?: string;
    icon: INavItem['icon'];
    id: string;
    label: string;
    sections: INavSection[];
    /**
     * Room after its sections for a page's own navigation (the documents'
     * tree), rendered there through `useDashboardPanel`.
     */
    slot?: boolean;
}

// ---------------------------------------------------------------------------
// ModulePanel
// ---------------------------------------------------------------------------

interface IModulePanelProps {
    activeHref?: string;
    className?: string;
    linkComponent?: LinkComponent;
    module: INavModule;
    onLinkClick?: () => void;
}

/** An item's actions, in a "⋯" menu at its end. */
function ItemMenu({
    actions,
    label,
}: {
    actions: NonNullable<INavItem['menu']>;
    label: string;
}) {
    const { __ } = useI18N();
    return (
        <DropdownMenu.Root>
            <DropdownMenu.Trigger asChild>
                <button
                    aria-label={__('Actions for %s', label)}
                    className={cn(
                        '-translate-y-1/2',
                        'absolute',
                        'data-[state=open]:opacity-100',
                        'focus-visible:opacity-100',
                        'group-hover/menu-item:opacity-100',
                        'hover:bg-accent',
                        'md:opacity-0',
                        'p-1',
                        'right-1',
                        'rounded-sm',
                        'top-1/2',
                    )}
                    title={__('Actions for %s', label)}
                    type="button"
                >
                    <Ellipsis className={cn('size-4')} />
                </button>
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
                <DropdownMenu.Content
                    align="start"
                    className={cn(
                        'bg-popover',
                        'border',
                        'min-w-40',
                        'p-1',
                        'rounded-md',
                        'shadow-md',
                        'text-popover-foreground',
                        'z-50',
                    )}
                    side="right"
                >
                    {actions.map((a) => (
                        <DropdownMenu.Item
                            className={cn(
                                'cursor-default',
                                'focus:bg-accent',
                                'outline-none',
                                'px-2',
                                'py-1.5',
                                'rounded-sm',
                                'select-none',
                                'text-sm',

                                a.destructive && 'text-destructive',
                            )}
                            key={a.label}
                            onSelect={a.onSelect}
                        >
                            {a.label}
                        </DropdownMenu.Item>
                    ))}
                </DropdownMenu.Content>
            </DropdownMenu.Portal>
        </DropdownMenu.Root>
    );
}

/**
 * Renders the section links of a given navigation module.
 * Used inside both the desktop sidebar content panel and the mobile drawer.
 */
function ModulePanel({
    activeHref,
    className,
    linkComponent: Link = 'a',
    module,
    onLinkClick,
}: IModulePanelProps) {
    const { __ } = useI18N();
    const mutedLabel = __('Muted');
    const registerSlot = React.useContext(DashboardPanelSlotContext);
    return (
        <div
            className={cn(
                'px-4',
                'py-3',
                'space-y-4',
                'text-sm',

                className,
            )}
        >
            {module.sections.map((section, index) => {
                // Its count after its title, named on hover.
                const count = section.count ? (
                    <span
                        aria-label={section.count.label}
                        className={cn(
                            'bg-primary',
                            'font-medium',
                            'leading-4',
                            'min-w-4',
                            'ml-1.5',
                            'px-1',
                            'rounded-full',
                            'text-[10px]',
                            'text-center',
                            'text-primary-foreground',
                        )}
                        data-slot="nav-section-count"
                        role="img"
                        title={section.count.label}
                    >
                        {section.count.value}
                    </span>
                ) : null;
                // What its items are for, under its title.
                const description = section.description ? (
                    <p
                        className={cn(
                            'pb-1',
                            'px-2',
                            'text-muted-foreground',
                            'text-xs',
                        )}
                        data-slot="nav-section-description"
                    >
                        {section.description}
                    </p>
                ) : null;
                const menu = (
                    <SidebarMenu>
                        {section.items.map((item) => {
                            const Icon = item.icon;
                            const open =
                                !!item.href && item.href === activeHref;
                            // After its label, as many as fit: the call,
                            // then something new, then a draft (not on the
                            // item open: the user is on it).
                            const marks: INavItemMark[] = [];
                            if (item.call) {
                                marks.push({
                                    icon: item.call.icon,
                                    key: 'call',
                                    label: item.call.label,
                                });
                            }
                            if (item.dot) {
                                marks.push({ key: 'dot', label: item.dot });
                            }
                            if (item.draft && !open) {
                                marks.push({
                                    key: 'draft',
                                    label: item.draft,
                                    tone: 'muted',
                                });
                            }
                            return (
                                <SidebarMenuItem
                                    className={cn(
                                        'text-muted-foreground',
                                        'hover:text-foreground',
                                        // A toggle on: as bright as a link.
                                        item.pressed && 'text-foreground',
                                        item.muted && 'opacity-60',
                                        // A new value flashes it again.
                                        !!item.flash &&
                                            'animate-reaction-flash',
                                        !!item.flash && 'rounded-md',
                                    )}
                                    key={`${item.key ?? item.label}:${item.flash ?? ''}`}
                                >
                                    <SidebarMenuButton
                                        asChild
                                        className="px-2"
                                        isActive={open}
                                    >
                                        <Link
                                            aria-pressed={item.pressed}
                                            // Room for its count (the
                                            // label cut short first), or for
                                            // its menu.
                                            className={cn(
                                                !!item.badge && 'pr-9',
                                                !item.badge &&
                                                    !!item.menu?.length &&
                                                    'pr-8',
                                            )}
                                            href={item.href}
                                            role={
                                                item.pressed === undefined
                                                    ? undefined
                                                    : 'button'
                                            }
                                            onClick={() => {
                                                item.onClick?.();
                                                // A toggle stays: the panel too.
                                                if (
                                                    item.pressed === undefined
                                                ) {
                                                    onLinkClick?.();
                                                }
                                            }}
                                        >
                                            {/* A toggle: a box, ticked while on. */}
                                            {item.pressed !== undefined && (
                                                <span
                                                    aria-hidden
                                                    className={cn(
                                                        'border',
                                                        'flex',
                                                        'items-center',
                                                        'justify-center',
                                                        'rounded-[4px]',
                                                        'shrink-0',
                                                        'size-4',

                                                        item.pressed
                                                            ? [
                                                                  'bg-primary',
                                                                  'border-primary',
                                                                  'text-primary-foreground',
                                                              ]
                                                            : 'border-input',
                                                    )}
                                                    data-slot="nav-toggle-box"
                                                >
                                                    {item.pressed && (
                                                        <Check
                                                            className={cn(
                                                                'size-3',
                                                            )}
                                                        />
                                                    )}
                                                </span>
                                            )}
                                            <Icon
                                                className="size-4"
                                                style={
                                                    item.color
                                                        ? { color: item.color }
                                                        : undefined
                                                }
                                            />
                                            {item.badge && (
                                                <SidebarMenuBadge>
                                                    <MarkTooltip
                                                        label={item.badgeLabel}
                                                    >
                                                        <span
                                                            className={cn(
                                                                'pointer-events-auto',
                                                            )}
                                                        >
                                                            {item.badge}
                                                        </span>
                                                    </MarkTooltip>
                                                </SidebarMenuBadge>
                                            )}
                                            <NavItemLabel
                                                label={item.label}
                                                marks={marks}
                                            />
                                            {item.muted && (
                                                <BellOff
                                                    aria-label={mutedLabel}
                                                    className={cn(
                                                        'ml-auto',
                                                        'shrink-0',
                                                        'size-3.5',
                                                    )}
                                                    role="img"
                                                />
                                            )}
                                            {item.suffix && (
                                                <span
                                                    className={cn('shrink-0')}
                                                >
                                                    {item.suffix}
                                                </span>
                                            )}
                                        </Link>
                                    </SidebarMenuButton>
                                    {!!item.menu?.length && (
                                        <ItemMenu
                                            actions={item.menu}
                                            label={item.label}
                                        />
                                    )}
                                </SidebarMenuItem>
                            );
                        })}
                    </SidebarMenu>
                );
                const labelClass = cn(
                    'font-medium',
                    'mb-1',
                    'text-muted-foreground',
                    'text-xs',
                    'tracking-wide',
                );
                if (section.collapsible && section.title) {
                    return (
                        <Collapsible
                            className={cn('group/section', 'space-y-2')}
                            key={section.title}
                        >
                            <SidebarGroupLabel asChild className={labelClass}>
                                <CollapsibleTrigger
                                    className={cn(
                                        'cursor-pointer',
                                        'gap-1',
                                        'w-full',
                                    )}
                                >
                                    <ChevronRight
                                        className={cn(
                                            'group-data-[state=open]/section:rotate-90',
                                            'transition-transform',
                                        )}
                                    />
                                    {section.title}
                                    {count}
                                </CollapsibleTrigger>
                            </SidebarGroupLabel>
                            <CollapsibleContent>
                                {description}
                                {menu}
                            </CollapsibleContent>
                        </Collapsible>
                    );
                }
                return (
                    <div className="space-y-2" key={section.title ?? index}>
                        {section.title && (
                            <SidebarGroupLabel className={labelClass}>
                                {section.titleHref ? (
                                    <Link
                                        className={cn(
                                            'hover:text-foreground',
                                            'hover:underline',
                                            'truncate',
                                        )}
                                        href={section.titleHref}
                                        onClick={() => onLinkClick?.()}
                                    >
                                        {section.title}
                                    </Link>
                                ) : (
                                    section.title
                                )}
                                {count}
                            </SidebarGroupLabel>
                        )}
                        {description}
                        {menu}
                    </div>
                );
            })}
            {module.slot && registerSlot && (
                <div data-slot="module-panel-slot" ref={registerSlot} />
            )}
        </div>
    );
}

// ---------------------------------------------------------------------------
// RailModuleButton
// ---------------------------------------------------------------------------

interface IRailModuleButtonProps {
    active: boolean;
    linkComponent: LinkComponent;
    module: INavModule;
    onSelect: () => void;
    /** Shows the module's label in a tooltip (not on mobile). */
    tooltip: boolean;
}

/** A module's icon, with its dot when it has news. */
function RailIcon({ module }: { module: INavModule }) {
    const Icon = module.icon;
    return (
        <span className={cn('relative', 'shrink-0')}>
            <Icon className="size-4" />
            {module.dot && (
                <span
                    className={cn(
                        '-right-0.5',
                        '-top-0.5',
                        'absolute',
                        'bg-primary',
                        'ring-2',
                        'ring-sidebar',
                        'rounded-full',
                        'size-2',
                    )}
                    data-slot="rail-dot"
                />
            )}
        </span>
    );
}

/**
 * A module's icon in the rail: opens its panel, and its link (`href`, else
 * its first item's) when it has one.
 */
function RailModuleButton({
    active,
    linkComponent: Link,
    module,
    onSelect,
    tooltip,
}: IRailModuleButtonProps) {
    const firstHref = module.href ?? module.sections[0]?.items[0]?.href;
    return (
        <SidebarMenuItem>
            <SidebarMenuButton
                aria-label={module.label}
                asChild={Boolean(firstHref)}
                className={cn('px-2.5', 'lg:px-2')}
                data-rail-module
                isActive={active}
                tooltip={{ children: module.label, hidden: !tooltip }}
                onClick={firstHref ? undefined : onSelect}
            >
                {firstHref ? (
                    <Link href={firstHref} onClick={onSelect}>
                        <RailIcon module={module} />
                        <span>{module.label}</span>
                    </Link>
                ) : (
                    <>
                        <RailIcon module={module} />
                        <span>{module.label}</span>
                    </>
                )}
            </SidebarMenuButton>
        </SidebarMenuItem>
    );
}

// ---------------------------------------------------------------------------
// PanelSearch
// ---------------------------------------------------------------------------

/**
 * The field at the top of a panel that opens the command palette, with its
 * shortcut (⌘K, Ctrl+K): where the palette is found without knowing it.
 */
function PanelSearch({ onOpen }: { onOpen: () => void }) {
    const { __ } = useI18N();
    const modifier = shortcutModifier(
        typeof navigator === 'undefined'
            ? ''
            : navigator.platform || navigator.userAgent,
    );
    return (
        <button
            className={cn(
                'bg-background',
                'border',
                'cursor-pointer',
                'flex',
                'gap-2',
                'h-8',
                'hover:border-ring',
                'items-center',
                'px-2.5',
                'rounded-md',
                'text-left',
                'text-muted-foreground',
                'text-sm',
                'w-full',
            )}
            data-slot="panel-search"
            type="button"
            onClick={onOpen}
        >
            <Search aria-hidden className={cn('shrink-0', 'size-3.5')} />
            <span className={cn('flex-1', 'truncate')}>
                {__('Search or go to…')}
            </span>
            <Kbd aria-hidden className={cn('hidden', 'lg:inline-block')}>
                {`${modifier}K`}
            </Kbd>
        </button>
    );
}

// ---------------------------------------------------------------------------
// AppSidebar
// ---------------------------------------------------------------------------

interface IAppSidebarProps extends Omit<
    React.ComponentProps<typeof Sidebar>,
    'className'
> {
    activeHref?: string;
    activeKey: string;
    className?: string;
    linkComponent?: LinkComponent;
    modules: INavModule[];
    onNavChange: (key: string) => void;
    /** Opens the command palette, from a field atop the panel. */
    onSearch?: () => void;
    /** Shown at the bottom of the rail, above the tools (the bell…). */
    rail?: React.ReactNode;
    settings?: INavModule;
    /** A module pinned to the bottom of the rail, above the settings. */
    tools?: INavModule;
}

/**
 * Two-panel desktop sidebar: a narrow icon rail on the left and an
 * expandable content panel showing the active module's sections.
 *
 * @param activeHref - The href of the currently active nav item (computed internally by Dashboard).
 * @param activeKey - Currently selected module identifier.
 * @param modules - Navigation modules rendered in the icon rail.
 * @param onNavChange - Callback fired when the user selects a different module.
 * @param settings - Settings module, pinned to the bottom of the icon rail.
 * @param tools - A module pinned to the bottom of the rail, above the settings (a workspace admin's tools).
 */
export function AppSidebar({
    activeHref,
    activeKey,
    className,
    linkComponent: Link = 'a',
    modules,
    onNavChange,
    onSearch,
    rail,
    settings,
    tools,
    ...props
}: IAppSidebarProps) {
    const { isMobile, setOpen, state } = useSidebar();
    const isCollapsed = state === 'collapsed';

    const activeModule =
        (settings?.id === activeKey ? settings : undefined) ??
        (tools?.id === activeKey ? tools : undefined) ??
        modules.find((module) => module.id === activeKey) ??
        modules[0];
    const activeNavLabel = activeModule.label;
    const ActiveIcon = activeModule.icon;

    return (
        <Sidebar
            className={cn(
                'overflow-hidden *:data-[sidebar=sidebar]:flex-row',
                className,
            )}
            collapsible="icon"
            {...props}
        >
            <Sidebar
                className={cn(
                    'w-[calc(var(--sidebar-width-icon)+1px)]!',
                    'border-r',
                )}
                collapsible="none"
            >
                <SidebarHeader className={cn('h-14', 'border-b')}>
                    <SidebarMenu className="my-auto">
                        <SidebarMenuItem>
                            <SidebarMenuButton
                                asChild
                                className={cn('lg:h-8', 'lg:p-0')}
                                size="lg"
                            >
                                <Link href="/">
                                    <div
                                        className={cn(
                                            'aspect-square',
                                            'flex',
                                            'items-center',
                                            'justify-center',
                                            'rounded-sm',
                                            'size-8',
                                        )}
                                    >
                                        <BPLogo className={cn('size-6')} />
                                    </div>
                                </Link>
                            </SidebarMenuButton>
                        </SidebarMenuItem>
                    </SidebarMenu>
                </SidebarHeader>

                <SidebarContent>
                    <SidebarGroup>
                        <SidebarGroupContent
                            className={cn('px-1.5', 'lg:px-0')}
                        >
                            <SidebarMenu>
                                {' '}
                                <SidebarMenuItem>
                                    <motion.div
                                        animate={{ opacity: 1 }}
                                        className={cn(
                                            isCollapsed
                                                ? 'hidden items-center justify-center sm:flex'
                                                : 'hidden',
                                        )}
                                        initial={{ opacity: 0 }}
                                        key={
                                            isCollapsed
                                                ? 'h-collapsed'
                                                : 'h-expanded'
                                        }
                                        transition={{ duration: 0.8 }}
                                    >
                                        <SidebarTrigger />
                                    </motion.div>
                                </SidebarMenuItem>
                                {modules.map((module) => (
                                    <RailModuleButton
                                        active={activeKey === module.id}
                                        key={module.id}
                                        linkComponent={Link}
                                        module={module}
                                        tooltip={!isMobile}
                                        onSelect={() => {
                                            onNavChange(module.id);
                                        }}
                                    />
                                ))}
                            </SidebarMenu>
                        </SidebarGroupContent>
                    </SidebarGroup>
                </SidebarContent>

                {(rail || settings || tools) && (
                    // The bell, tools then settings, pinned to the bottom of
                    // the rail, clear of the browser's link preview in the
                    // bottom corner.
                    <SidebarFooter className={cn('pb-5')}>
                        <SidebarMenu className={cn('px-1.5', 'lg:px-0')}>
                            {rail && (
                                <SidebarMenuItem
                                    className={cn(
                                        'flex',
                                        'flex-col',
                                        'gap-1',
                                        'items-center',
                                    )}
                                >
                                    {rail}
                                </SidebarMenuItem>
                            )}
                            {tools && (
                                <RailModuleButton
                                    active={activeKey === tools.id}
                                    linkComponent={Link}
                                    module={tools}
                                    tooltip={!isMobile}
                                    onSelect={() => {
                                        onNavChange(tools.id);
                                    }}
                                />
                            )}
                            {settings && (
                                <RailModuleButton
                                    active={activeKey === settings.id}
                                    linkComponent={Link}
                                    module={settings}
                                    tooltip={!isMobile}
                                    onSelect={() => {
                                        onNavChange(settings.id);
                                    }}
                                />
                            )}
                        </SidebarMenu>
                    </SidebarFooter>
                )}
            </Sidebar>

            <Sidebar
                // Next to the icon rail: what is left of the sidebar's width,
                // never more (its content would go under the edge).
                className={cn('flex-1', 'hidden', 'lg:flex', 'min-w-0')}
                collapsible="none"
            >
                <SidebarHeader
                    className={cn('border-b', 'gap-3.5', 'h-14', 'px-4')}
                >
                    <div
                        className={cn(
                            'flex',
                            'items-center',
                            'justify-between',
                            'my-auto',
                            'w-full',
                        )}
                    >
                        <div
                            className={cn(
                                'flex',
                                'font-medium',
                                'gap-2',
                                'items-center',
                                'text-base',
                                'text-foreground',
                            )}
                        >
                            {/* The same icon as in the rail. */}
                            <ActiveIcon
                                aria-hidden
                                className={cn('shrink-0', 'size-4')}
                            />
                            {activeNavLabel}
                        </div>
                        <div className={cn('hidden', 'sm:block')}>
                            <SidebarTrigger />
                        </div>
                    </div>
                </SidebarHeader>

                <SidebarContent className="overflow-hidden">
                    {onSearch && (
                        <div className={cn('pt-3', 'px-3')}>
                            <PanelSearch onOpen={onSearch} />
                        </div>
                    )}
                    {/* Radix lays its content out as a table, as wide as its
                        longest row: kept to the panel's width instead, for
                        long labels to be cut short. */}
                    <ScrollArea
                        className={cn(
                            '[&_[data-slot=scroll-area-viewport]>div]:block!',
                            'flex-1',
                            'min-h-0',
                        )}
                    >
                        <SidebarGroup className="px-0">
                            <SidebarGroupContent>
                                <ModulePanel
                                    activeHref={activeHref}
                                    linkComponent={Link}
                                    module={activeModule}
                                    onLinkClick={
                                        isMobile
                                            ? () => setOpen(false)
                                            : undefined
                                    }
                                />
                            </SidebarGroupContent>
                        </SidebarGroup>
                    </ScrollArea>
                </SidebarContent>
            </Sidebar>
        </Sidebar>
    );
}

// ---------------------------------------------------------------------------
// CopyBreadcrumb
// ---------------------------------------------------------------------------

/** How long the "copied" feedback stays, in milliseconds. */
const COPY_FEEDBACK_MS = 1500;

interface ICopyBreadcrumbProps {
    /** Text written to the clipboard. */
    copy: string;
    /** The segment is the current page (the last one). */
    current: boolean;
    label: React.ReactNode;
}

/**
 * A breadcrumb segment that copies `copy` to the clipboard on click. A
 * tooltip says it can be copied, then confirms it; the segment flashes and
 * pops once copied.
 */
function CopyBreadcrumb({ copy, current, label }: ICopyBreadcrumbProps) {
    const { __ } = useI18N();
    const [state, setState] = React.useState<'copied' | 'failed' | 'idle'>(
        'idle',
    );
    const [hovered, setHovered] = React.useState(false);
    // Changes on every copy, so a new copy restarts the feedback timer.
    const [copies, setCopies] = React.useState(0);
    const pop = useAnimationControls();

    React.useEffect(() => {
        if (state === 'idle') return;
        const timer = window.setTimeout(
            () => setState('idle'),
            COPY_FEEDBACK_MS,
        );
        return () => window.clearTimeout(timer);
    }, [state, /* effect dep */ copies]);

    const onCopy = () => {
        navigator.clipboard.writeText(copy).then(
            () => {
                setState('copied');
                setCopies((c) => c + 1);
                void pop.start({
                    scale: [1, 1.15, 1],
                    transition: { duration: 0.3 },
                });
            },
            () => setState('failed'),
        );
    };

    return (
        <TooltipProvider delayDuration={200}>
            <Tooltip
                open={hovered || state !== 'idle'}
                onOpenChange={setHovered}
            >
                <TooltipTrigger asChild>
                    <motion.button
                        animate={pop}
                        aria-current={current ? 'page' : undefined}
                        className={cn(
                            '-mx-1',
                            'cursor-copy',
                            'duration-300',
                            'focus-visible:outline-none',
                            'focus-visible:ring-[3px]',
                            'focus-visible:ring-ring/50',
                            'hover:text-foreground',
                            'px-1',
                            'rounded-sm',
                            'tabular-nums',
                            'transition-colors',

                            current && 'text-foreground',
                            state === 'copied' && [
                                'bg-primary/15',
                                'text-primary',
                            ],
                        )}
                        type="button"
                        onClick={onCopy}
                    >
                        {label}
                    </motion.button>
                </TooltipTrigger>
                <TooltipContent>
                    {state === 'copied'
                        ? __('Copied!')
                        : state === 'failed'
                          ? __('Copy failed')
                          : __('Click to copy')}
                </TooltipContent>
            </Tooltip>
        </TooltipProvider>
    );
}

// ---------------------------------------------------------------------------
// PageHeader
// ---------------------------------------------------------------------------

/**
 * The page's actions in a "⋯" menu, in place of their buttons below `xl`,
 * where a row of buttons would take too much of the screen.
 */
/**
 * A page's views (a list, its code…) as a segmented switch beside its
 * title: links, the current one pressed.
 */
function ViewSwitch({
    Link,
    views,
}: {
    Link: LinkComponent;
    views: IDashboardView[];
}) {
    const { __ } = useI18N();
    return (
        <nav
            aria-label={__('Views')}
            className={cn(
                'bg-muted/60',
                'border',
                'flex',
                'gap-0.5',
                'p-0.5',
                'rounded-lg',
                'shrink-0',
            )}
            data-slot="dashboard-views"
        >
            {views.map((view) => {
                const Icon = view.icon;
                return (
                    <Link
                        aria-current={view.active ? 'page' : undefined}
                        className={cn(
                            'aria-[current=page]:bg-background',
                            'aria-[current=page]:shadow-sm',
                            'aria-[current=page]:text-foreground',
                            'flex',
                            'font-medium',
                            'gap-1.5',
                            'hover:text-foreground',
                            'items-center',
                            'px-2.5',
                            'py-1',
                            'rounded-md',
                            'text-muted-foreground',
                            'text-sm',
                            'transition-colors',
                        )}
                        href={view.href}
                        key={view.href}
                    >
                        {Icon && <Icon className={cn('size-4')} />}
                        {view.label}
                    </Link>
                );
            })}
        </nav>
    );
}

/**
 * A header action's key: what it does, not where it sits, so going to
 * another page doesn't reuse (and animate) a button for a different action.
 */
function actionKey(action: IDashboardAction, index: number): string {
    if (action.id) return action.id;
    const label = typeof action.label === 'string' ? action.label : index;
    return `${action.href ?? ''}|${label}`;
}

function ActionsMenu({
    actions,
    Link,
}: {
    actions: IDashboardAction[];
    Link: LinkComponent;
}) {
    const { __ } = useI18N();
    const itemClass = cn(
        'cursor-default',
        'data-disabled:opacity-50',
        'flex',
        'focus:bg-accent',
        'focus:text-accent-foreground',
        'gap-2',
        'items-center',
        'outline-none',
        'px-2',
        'py-2',
        'rounded-sm',
        'select-none',
        'text-sm',
    );
    return (
        <DropdownMenu.Root>
            <DropdownMenu.Trigger asChild>
                <Button
                    aria-label={__('Actions')}
                    className={cn('shrink-0')}
                    size="icon-sm"
                    title={__('Actions')}
                    type="button"
                    variant="outline"
                >
                    <Ellipsis />
                </Button>
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
                <DropdownMenu.Content
                    align="end"
                    className={cn(
                        'bg-popover',
                        'border',
                        'data-[side=bottom]:slide-in-from-top-2',
                        'data-[side=top]:slide-in-from-bottom-2',
                        'data-[state=closed]:fade-out-0',
                        'data-[state=closed]:zoom-out-95',
                        'data-[state=open]:animate-in',
                        'data-[state=open]:fade-in-0',
                        'data-[state=open]:zoom-in-95',
                        'min-w-48',
                        'origin-(--radix-dropdown-menu-content-transform-origin)',
                        'overflow-hidden',
                        'p-1',
                        'rounded-md',
                        'shadow-md',
                        'text-popover-foreground',
                        'z-50',
                    )}
                    data-slot="page-actions-menu"
                    sideOffset={6}
                >
                    {actions.map((action, index) => {
                        const Icon = action.icon;
                        const inner = (
                            <>
                                {Icon && <Icon className={cn('size-4')} />}
                                {action.label}
                            </>
                        );
                        return action.href ? (
                            <DropdownMenu.Item
                                asChild
                                className={itemClass}
                                key={index}
                            >
                                <Link href={action.href}>{inner}</Link>
                            </DropdownMenu.Item>
                        ) : (
                            <DropdownMenu.Item
                                className={itemClass}
                                disabled={action.disabled}
                                key={index}
                                title={action.reason}
                                onSelect={action.onClick}
                            >
                                {inner}
                            </DropdownMenu.Item>
                        );
                    })}
                </DropdownMenu.Content>
            </DropdownMenu.Portal>
        </DropdownMenu.Root>
    );
}

interface IPageHeaderProps {
    actions: IDashboardAction[] | null;
    /** Instance mode: says that changes reach every workspace. */
    admin?: boolean;
    breadcrumb: IDashboardBreadcrumbItem[] | null;
    /** Slim: the breadcrumb and the actions as icons, on one line. */
    compact?: boolean;
    description: React.ReactNode | null;
    linkComponent?: LinkComponent;
    /** Its root: the glow behind it is sized on it. */
    rootRef?: React.Ref<HTMLDivElement>;
    title: React.ReactNode | null;
    views?: IDashboardView[] | null;
}

/**
 * Renders the dashboard page header zone: optional breadcrumb, title +
 * description, action buttons, and a trailing separator. Hidden entirely
 * when no metadata is set.
 */
function PageHeader({
    actions,
    admin,
    breadcrumb,
    compact = false,
    description,
    linkComponent: Link = 'a',
    rootRef,
    title,
    views,
}: IPageHeaderProps) {
    const { __ } = useI18N();
    const descriptionRef = React.useRef<HTMLParagraphElement>(null);
    const [descriptionExpanded, setDescriptionExpanded] = React.useState(false);
    const [descriptionOverflows, setDescriptionOverflows] =
        React.useState(false);

    React.useLayoutEffect(() => {
        const el = descriptionRef.current;
        if (!el || descriptionExpanded) {
            return;
        }
        setDescriptionOverflows(el.scrollHeight - el.clientHeight > 1);
    }, [/* effect dep */ description, descriptionExpanded]);

    const hasContent =
        title !== null ||
        description !== null ||
        (breadcrumb !== null && breadcrumb.length > 0) ||
        (actions !== null && actions.length > 0);

    if (!hasContent) return null;

    // Several actions: a menu on small screens, buttons from `xl` up.
    const collapsed = actions !== null && actions.length > 1;
    const menu = collapsed ? (
        <div className={cn('xl:hidden')}>
            <ActionsMenu actions={actions} Link={Link} />
        </div>
    ) : null;
    const crumbs = breadcrumb && breadcrumb.length > 0 && (
        <nav
            aria-label="Breadcrumb"
            className={cn(
                'flex',
                'flex-wrap',
                'gap-1',
                'items-center',
                'text-muted-foreground',
                'text-sm',
            )}
        >
            {breadcrumb.map((item, index) => {
                const isLast = index === breadcrumb.length - 1;
                const Icon = item.icon;
                const label = Icon ? (
                    <>
                        <Icon className={cn('shrink-0', 'size-3.5')} />
                        {item.label}
                    </>
                ) : (
                    item.label
                );
                const withIcon = Icon
                    ? cn('gap-1', 'inline-flex', 'items-center')
                    : undefined;
                return (
                    <React.Fragment key={index}>
                        {index > 0 && <span aria-hidden="true">/</span>}
                        {item.href && !isLast ? (
                            <Link
                                className={cn(
                                    'hover:text-foreground',
                                    'transition-colors',
                                    withIcon,
                                )}
                                href={item.href}
                            >
                                {label}
                            </Link>
                        ) : item.copy !== undefined ? (
                            <CopyBreadcrumb
                                copy={item.copy}
                                current={isLast}
                                label={item.label}
                            />
                        ) : (
                            <span
                                aria-current={isLast ? 'page' : undefined}
                                className={cn(
                                    isLast && 'text-foreground',
                                    withIcon,
                                )}
                            >
                                {label}
                            </span>
                        )}
                    </React.Fragment>
                );
            })}
        </nav>
    );

    // Slim: where it is, then its actions as icons (named on hover).
    if (compact) {
        return (
            <div className={cn('flex', 'flex-col', 'gap-2')} ref={rootRef}>
                <div className={cn('flex', 'gap-2', 'items-center', 'min-h-8')}>
                    <div className={cn('flex-1', 'min-w-0')}>{crumbs}</div>
                    {views && views.length > 1 && (
                        <ViewSwitch Link={Link} views={views} />
                    )}
                    {actions?.map((action, index) => {
                        const Icon = action.icon;
                        const name =
                            typeof action.label === 'string'
                                ? action.label
                                : undefined;
                        const inner = Icon ? (
                            <Icon className={cn('size-4')} />
                        ) : (
                            action.label
                        );
                        const props = {
                            'aria-label': Icon ? name : undefined,
                            className: cn(action.className),
                            size: Icon ? ('icon-sm' as const) : ('sm' as const),
                            title: name,
                            variant: 'ghost' as const,
                        };
                        if (action.href) {
                            return (
                                <Button
                                    asChild
                                    key={actionKey(action, index)}
                                    {...props}
                                >
                                    <Link href={action.href}>{inner}</Link>
                                </Button>
                            );
                        }
                        return (
                            <span
                                key={actionKey(action, index)}
                                title={action.reason}
                            >
                                <Button
                                    {...props}
                                    disabled={action.disabled}
                                    onClick={action.onClick}
                                >
                                    {inner}
                                </Button>
                            </span>
                        );
                    })}
                </div>
                <Separator />
            </div>
        );
    }

    const titled = title !== null || description !== null;

    return (
        <div className={cn('flex', 'flex-col', 'gap-4')} ref={rootRef}>
            {crumbs}

            {titled && (
                <div className={cn('flex', 'gap-2', 'items-start')}>
                    <header
                        className={cn(
                            'flex',
                            'flex-1',
                            'flex-col',
                            'gap-1',
                            'min-w-0',
                        )}
                    >
                        {title !== null && (
                            <h1
                                className={cn(
                                    'font-semibold',
                                    'text-2xl',
                                    'tracking-tight',
                                )}
                            >
                                {title}
                            </h1>
                        )}
                        {description !== null && (
                            <div className={cn('flex', 'flex-col', 'gap-1')}>
                                <p
                                    className={cn(
                                        'text-muted-foreground',
                                        'text-sm',
                                        'whitespace-pre-line',

                                        !descriptionExpanded && 'line-clamp-3',
                                    )}
                                    ref={descriptionRef}
                                >
                                    {description}
                                </p>
                                {descriptionOverflows && (
                                    <button
                                        className={cn(
                                            'hover:underline',
                                            'self-start',
                                            'text-primary',
                                            'text-sm',
                                        )}
                                        type="button"
                                        onClick={() =>
                                            setDescriptionExpanded((v) => !v)
                                        }
                                    >
                                        {descriptionExpanded
                                            ? __('See less')
                                            : __('See more')}
                                    </button>
                                )}
                            </div>
                        )}
                        {admin && (
                            <p
                                className={cn(
                                    'flex',
                                    'gap-1.5',
                                    'items-center',
                                    'text-admin-signal',
                                    'text-sm',
                                )}
                                data-slot="dashboard-admin-warning"
                            >
                                <TriangleAlert
                                    aria-hidden
                                    className={cn('shrink-0', 'size-3.5')}
                                />
                                {__(
                                    'Applies to every workspace on this server.',
                                )}
                            </p>
                        )}
                    </header>
                    {views && views.length > 1 && (
                        <ViewSwitch Link={Link} views={views} />
                    )}
                    {menu}
                </div>
            )}

            {!titled && menu}

            {actions && actions.length > 0 && (
                <div
                    className={cn(
                        'flex-wrap',
                        'gap-2',
                        'items-center',
                        collapsed ? 'hidden' : 'flex',
                        collapsed && 'xl:flex',
                    )}
                >
                    {actions.map((action, index) => {
                        const Icon = action.icon;
                        const inner = (
                            <>
                                {Icon && <Icon className={cn('size-4')} />}
                                {action.label}
                            </>
                        );
                        if (action.href) {
                            return (
                                <Button
                                    asChild
                                    className={cn(action.className)}
                                    key={actionKey(action, index)}
                                    size="sm"
                                >
                                    <Link href={action.href}>{inner}</Link>
                                </Button>
                            );
                        }
                        // A disabled button gets no pointer events: its
                        // reason goes on a wrapper.
                        return (
                            <span
                                key={actionKey(action, index)}
                                title={action.reason}
                            >
                                <Button
                                    className={cn(action.className)}
                                    disabled={action.disabled}
                                    size="sm"
                                    onClick={action.onClick}
                                >
                                    {inner}
                                </Button>
                            </span>
                        );
                    })}
                </div>
            )}

            <Separator />
        </div>
    );
}

// ---------------------------------------------------------------------------
// Dashboard
// ---------------------------------------------------------------------------

// Whether `prefix` is a prefix of `pathname` on whole segments, so
// `/projects/web` matches `/projects/web/tasks` but not `/projects/web-app`.
function isPathPrefix(pathname: string, prefix: string): boolean {
    if (prefix.endsWith('/')) {
        return pathname.startsWith(prefix);
    }
    return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

// The href of the active item: the one whose `activePrefix` (or `href`) is
// the longest prefix of the current path, on whole segments.
function findActiveHref(
    modules: INavModule[],
    pathname: string,
): string | undefined {
    return modules
        .flatMap((m) => m.sections.flatMap((s) => s.items))
        .filter((i): i is INavItem & { href: string } => !!i.href)
        .map((i) => ({ href: i.href, prefix: i.activePrefix ?? i.href }))
        .sort((a, b) => b.prefix.length - a.prefix.length)
        .find((i) => isPathPrefix(pathname, i.prefix))?.href;
}

// The module to open: the one with the item found by `findActiveHref`,
// unless a module's own `activePrefix` matches the path more closely.
function findActiveModuleId(
    modules: INavModule[],
    pathname: string | undefined,
    activeHref: string | undefined,
): string | undefined {
    const byItem = activeHref
        ? modules.find((m) =>
              m.sections.some((s) =>
                  s.items.some((i) => i.href === activeHref),
              ),
          )
        : undefined;
    const itemPrefix = byItem
        ? (byItem.sections
              .flatMap((s) => s.items)
              .find((i) => i.href === activeHref)?.activePrefix ?? activeHref)
        : undefined;
    const byPrefix = pathname
        ? modules
              .filter(
                  (m): m is INavModule & { activePrefix: string } =>
                      !!m.activePrefix &&
                      isPathPrefix(pathname, m.activePrefix),
              )
              .sort((a, b) => b.activePrefix.length - a.activePrefix.length)[0]
        : undefined;
    if (
        byPrefix &&
        (!itemPrefix || byPrefix.activePrefix.length > itemPrefix.length)
    ) {
        return byPrefix.id;
    }
    return byItem?.id;
}

interface IDashboardProps {
    admin?: boolean;
    children?: React.ReactNode;
    className?: string;
    currentLocation?: string;
    /**
     * The sidebar's panel open until the user folds or opens it (their
     * choice is kept per screen size). Default: open.
     */
    defaultSidebarOpen?: boolean;
    linkComponent?: LinkComponent;
    modules: INavModule[];
    /** A module chosen in the rail or the bottom tab bar. */
    onModuleSelect?: (id: string) => void;
    /**
     * Opens the command palette: a field atop every panel, and in the
     * mobile drawer.
     */
    onSearch?: () => void;
    /** At the bottom of the rail, above the tools (the notification bell). */
    rail?: React.ReactNode;
    settings?: INavModule;
    /**
     * The window title's parts between "BusyPeople" and the module (the
     * workspace's name).
     */
    titleTrail?: string[];
    /** A module pinned above the settings (a workspace admin's tools). */
    tools?: INavModule;
}

/**
 * Full dashboard layout with responsive behaviour.
 *
 * - **Desktop**: collapsible two-panel sidebar (icon rail + content) with an
 *   inset main area and a sidebar trigger.
 * - **Mobile**: bottom tab bar for module switching, a Sheet sidebar opened
 *   via the trigger button, and a Drawer for the active module panel.
 *
 * @param admin - Instance mode: a warm tint and a coral line behind the page header, the active module in coral in the rail, and a warning under the title.
 * @param children - Main content displayed in the inset area beside the sidebar.
 * @param defaultSidebarOpen - The sidebar's panel open until the user chooses (kept per screen size).
 * @param currentLocation - Current pathname used to highlight the active nav item via longest-prefix match.
 * @param modules - Navigation modules rendered in the icon rail and bottom tab bar.
 * @param onModuleSelect - A module chosen in the rail or the bottom tab bar.
 * @param onSearch - Opens the command palette, from a field atop every panel.
 * @param settings - Settings module (preferences, log out…): pinned to the bottom of the icon rail, and last in the bottom tab bar.
 * @param tools - A module pinned above the settings in the rail, and before them in the bottom tab bar.
 */
export function Dashboard({
    admin,
    children,
    className,
    currentLocation,
    defaultSidebarOpen = true,
    linkComponent: Link = 'a',
    modules,
    onModuleSelect,
    onSearch,
    rail,
    settings,
    titleTrail,
    tools,
}: IDashboardProps) {
    // Every module, the tools then the settings last (as in the bottom tab
    // bar).
    const allModules = [
        ...modules,
        ...(tools ? [tools] : []),
        ...(settings ? [settings] : []),
    ];
    const activeHref = currentLocation
        ? findActiveHref(allModules, currentLocation)
        : undefined;
    const derivedActiveKey = findActiveModuleId(
        allModules,
        currentLocation,
        activeHref,
    );
    const [activeKey, setActiveKey] = React.useState<string>(
        derivedActiveKey ?? modules[0].id,
    );
    React.useEffect(() => {
        if (derivedActiveKey) {
            setActiveKey(derivedActiveKey);
        }
    }, [derivedActiveKey]);
    const [isMobilePanelOpen, setIsMobilePanelOpen] = React.useState(false);
    // Another page: from its top, not where the last one was scrolled to.
    const content = React.useRef<HTMLElement>(null);
    React.useEffect(() => {
        content.current?.scrollTo({ top: 0 });
    }, [/* effect dep */ currentLocation]);

    const [pageTitle, setPageTitle] = React.useState<React.ReactNode | null>(
        null,
    );
    const [pageDescription, setPageDescription] =
        React.useState<React.ReactNode | null>(null);
    const [pageBreadcrumb, setPageBreadcrumb] = React.useState<
        IDashboardBreadcrumbItem[] | null
    >(null);
    const [pageActions, setPageActions] = React.useState<
        IDashboardAction[] | null
    >(null);
    const [pageViews, setPageViews] = React.useState<IDashboardView[] | null>(
        null,
    );
    const [pageBare, setPageBare] = React.useState(false);
    const [pageCompact, setPageCompact] = React.useState(false);
    // The page header's height: the glow behind it stops where it ends.
    const [headerHeight, setHeaderHeight] = React.useState(0);
    const headerObserver = React.useRef<ResizeObserver | null>(null);
    const headerRef = React.useCallback((el: HTMLDivElement | null) => {
        headerObserver.current?.disconnect();
        headerObserver.current = null;
        if (!el) {
            setHeaderHeight(0);
            return;
        }
        const measure = () => setHeaderHeight(el.offsetTop + el.offsetHeight);
        measure();
        headerObserver.current = new ResizeObserver(measure);
        headerObserver.current.observe(el);
    }, []);

    // The panel slots shown (the desktop panel's, the mobile drawer's while
    // open): a page renders into the last one.
    const [slots, setSlots] = React.useState<HTMLElement[]>([]);
    const registerSlot = React.useCallback((element: HTMLElement | null) => {
        if (!element) return undefined;
        setSlots((current) => [...current, element]);
        return () =>
            setSlots((current) => current.filter((e) => e !== element));
    }, []);
    const panel = slots[slots.length - 1] ?? null;

    const dashboardCtx = React.useMemo<IDashboardContextValue>(
        () => ({
            setActions: setPageActions,
            setBare: setPageBare,
            setBreadcrumb: setPageBreadcrumb,
            setCompact: setPageCompact,
            setDescription: setPageDescription,
            setTitle: setPageTitle,
            setViews: setPageViews,
        }),
        [],
    );

    const activeModule =
        allModules.find((module) => module.id === activeKey) ?? modules[0];
    const activeNavLabel = activeModule.label;
    const ActiveIcon = activeModule.icon;

    // The desktop sidebar's width: resizable, kept on this browser once a
    // drag ends.
    const [sidebarWidth, setSidebarWidth] = React.useState(loadSidebarWidth);
    const [resizing, setResizing] = React.useState(false);
    React.useEffect(() => {
        if (!resizing) saveSidebarWidth(sidebarWidth);
    }, [resizing, sidebarWidth]);

    // The window's title, its whole path for a readable history:
    // BusyPeople > workspace > module > page, a part repeating the one
    // before left out (the documents' root in Documents).
    const titleText =
        typeof pageTitle === 'string' || typeof pageTitle === 'number'
            ? String(pageTitle)
            : '';
    const titleKey = (titleTrail ?? []).join('\u0000');
    React.useEffect(() => {
        const parts = [
            'BusyPeople',
            ...(titleKey ? titleKey.split('\u0000') : []),
            activeNavLabel,
            titleText,
        ].filter((part, index, all) => !!part && part !== all[index - 1]);
        document.title = parts.join(' > ');
    }, [activeNavLabel, titleKey, titleText]);

    return (
        <DashboardContext.Provider value={dashboardCtx}>
            <DashboardPanelSlotContext.Provider value={registerSlot}>
                <DashboardPanelContext.Provider value={panel}>
                    <SidebarProvider
                        // Large screens: the page sits in a rounded panel inset on
                        // the sidebar's colour.
                        className={cn(
                            'lg:bg-sidebar',
                            // Dragging its edge: the sidebar follows at once.
                            resizing && '**:transition-none',
                            resizing && 'cursor-col-resize',
                            resizing && 'select-none',
                            className,
                        )}
                        data-admin={admin || undefined}
                        defaultOpen={defaultSidebarOpen}
                        style={
                            {
                                '--sidebar-width': `${sidebarWidth}px`,
                            } as React.CSSProperties
                        }
                    >
                        <div className={cn('hidden', 'lg:block')}>
                            <AppSidebar
                                activeHref={activeHref}
                                activeKey={activeKey}
                                linkComponent={Link}
                                modules={modules}
                                rail={rail}
                                settings={settings}
                                tools={tools}
                                onNavChange={(key) => {
                                    setActiveKey(key);
                                    onModuleSelect?.(key);
                                }}
                                onSearch={onSearch}
                            />
                        </div>
                        <SidebarResizer
                            width={sidebarWidth}
                            onResize={setSidebarWidth}
                            onResizing={setResizing}
                        />

                        {/* min-w-0: a flex item never shrinks below its content's
                    width, so wide content (a kanban board) would stretch the
                    page past the screen instead of scrolling itself. */}
                        <SidebarInset
                            className={cn(
                                'lg:border',
                                'lg:m-2',
                                'lg:ml-0',
                                'lg:pb-0',
                                'lg:rounded-xl',
                                'lg:shadow-sm',
                                'min-h-0',
                                'min-w-0',
                                'overflow-y-auto',
                                // Room for the bottom tab bar on small screens.
                                'pb-12',
                            )}
                            ref={content}
                        >
                            <div
                                className={cn(
                                    'flex',
                                    'flex-1',
                                    'flex-col',
                                    'gap-4',
                                )}
                            >
                                <div
                                    className={cn(
                                        'bg-background',
                                        'border-b',
                                        'flex',
                                        'gap-2',
                                        'h-14',
                                        'items-center',
                                        'lg:hidden',
                                        'px-4',
                                        'sticky',
                                        'top-0',
                                        'z-40',
                                    )}
                                >
                                    <SidebarTrigger />
                                    <Separator
                                        className={cn(
                                            'mr-2',
                                            'data-[orientation=vertical]:h-4',
                                        )}
                                        orientation="vertical"
                                    />
                                    <Link href="#">
                                        <div
                                            className={cn(
                                                'aspect-square',
                                                'flex',
                                                'items-center',
                                                'justify-center',
                                                'rounded-sm',
                                                'size-8',
                                            )}
                                        >
                                            <BPLogo className={cn('size-6')} />
                                        </div>
                                    </Link>
                                    <div
                                        className={cn(
                                            'flex',
                                            'font-medium',
                                            'gap-1.5',
                                            'items-center',
                                            'ml-auto',
                                            'text-muted-foreground',
                                            'text-sm',
                                        )}
                                    >
                                        {/* The same icon as in the bottom bar. */}
                                        <ActiveIcon
                                            aria-hidden
                                            className={cn('shrink-0', 'size-4')}
                                        />
                                        {activeNavLabel}
                                    </div>
                                </div>

                                <div
                                    className={cn(
                                        'flex',
                                        'flex-1',
                                        'flex-col',
                                        'isolate',
                                        'relative',
                                        // A bare page draws its own header, edge to
                                        // edge.
                                        !pageBare && 'gap-4',
                                        !pageBare && 'p-4',
                                    )}
                                    data-bare={pageBare || undefined}
                                >
                                    {/* The page header stays in view while the page
                                    scrolls, under the mobile bar; edge to edge so
                                    nothing shows around it. Gone with no header. */}
                                    {!pageBare && (
                                        <div
                                            className={cn(
                                                '-mb-4',
                                                '-mt-4',
                                                '-mx-4',
                                                'bg-background',
                                                'empty:hidden',
                                                'lg:top-0',
                                                'pb-4',
                                                'pt-4',
                                                'px-4',
                                                'sticky',
                                                'top-14',
                                                'z-30',
                                            )}
                                            data-slot="dashboard-page-header"
                                        >
                                            {/* Soft colour glows behind the page header,
                                            down to its end, no further. */}
                                            {headerHeight > 0 && (
                                                <div
                                                    aria-hidden
                                                    className={cn(
                                                        '-z-10',
                                                        'absolute',
                                                        'dashboard-wash',
                                                        'inset-x-0',
                                                        'pointer-events-none',
                                                        'top-0',
                                                    )}
                                                    data-slot="dashboard-wash"
                                                    style={{
                                                        height: headerHeight,
                                                    }}
                                                />
                                            )}
                                            <PageHeader
                                                actions={pageActions}
                                                admin={admin}
                                                breadcrumb={pageBreadcrumb}
                                                compact={pageCompact}
                                                description={pageDescription}
                                                linkComponent={Link}
                                                rootRef={headerRef}
                                                title={pageTitle}
                                                views={pageViews}
                                            />
                                        </div>
                                    )}
                                    {children}
                                </div>
                            </div>
                        </SidebarInset>

                        <Drawer
                            dismissible
                            open={isMobilePanelOpen}
                            onOpenChange={setIsMobilePanelOpen}
                        >
                            <DrawerContent className="lg:hidden">
                                <DrawerHeader>
                                    <DrawerTitle
                                        className={cn(
                                            'flex',
                                            'gap-2',
                                            'items-center',
                                        )}
                                    >
                                        <ActiveIcon
                                            aria-hidden
                                            className={cn('shrink-0', 'size-4')}
                                        />
                                        {activeNavLabel}
                                    </DrawerTitle>
                                </DrawerHeader>
                                {onSearch && (
                                    <div className={cn('pb-2', 'px-4')}>
                                        <PanelSearch
                                            onOpen={() => {
                                                setIsMobilePanelOpen(false);
                                                onSearch();
                                            }}
                                        />
                                    </div>
                                )}
                                <div className="pb-6">
                                    <ModulePanel
                                        activeHref={activeHref}
                                        linkComponent={Link}
                                        module={activeModule}
                                        onLinkClick={() =>
                                            setIsMobilePanelOpen(false)
                                        }
                                    />
                                </div>
                            </DrawerContent>
                        </Drawer>

                        <nav
                            className={cn(
                                'backdrop-blur',
                                'bg-background/95',
                                'border-t',
                                'bottom-0',
                                'fixed',
                                'inset-x-0',
                                'lg:hidden',
                                'z-40',
                            )}
                        >
                            <div
                                className={cn('grid')}
                                style={{
                                    gridTemplateColumns: `repeat(${allModules.length}, minmax(0, 1fr))`,
                                }}
                            >
                                {allModules.map((module) => {
                                    const Icon = module.icon;
                                    const isActive = module.id === activeKey;
                                    return (
                                        <button
                                            aria-label={module.label}
                                            className={cn(
                                                'flex',
                                                'flex-col',
                                                'items-center',
                                                'justify-center',
                                                'py-3',
                                                'text-xs',

                                                isActive
                                                    ? 'text-foreground'
                                                    : 'text-muted-foreground',
                                                !isActive &&
                                                    'hover:text-foreground',
                                            )}
                                            key={module.id}
                                            type="button"
                                            onClick={() => {
                                                setActiveKey(module.id);
                                                setIsMobilePanelOpen(true);
                                                onModuleSelect?.(module.id);
                                            }}
                                        >
                                            <Icon
                                                className={cn('h-5', 'w-5')}
                                            />
                                            <span className={cn('sr-only')}>
                                                {module.label}
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>
                        </nav>
                    </SidebarProvider>
                </DashboardPanelContext.Provider>
            </DashboardPanelSlotContext.Provider>
        </DashboardContext.Provider>
    );
}
