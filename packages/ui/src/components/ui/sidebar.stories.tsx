import * as React from 'react';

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
    SidebarMenuSkeleton,
    SidebarMenuSub,
    SidebarMenuSubButton,
    SidebarMenuSubItem,
    SidebarProvider,
    SidebarSeparator,
    SidebarTrigger,
} from '@busypeople/ui/components/sidebar';
import I18NProvider from '@busypeople/ui/hooks/i18n/provider';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

import type { Meta, StoryObj } from '@storybook/react-vite';
import {
    HomeIcon,
    InboxIcon,
    SearchIcon,
    SettingsIcon,
    UserIcon,
} from 'lucide-react';
import { expect, userEvent, within } from 'storybook/test';

const meta: Meta<typeof SidebarProvider> = {
    component: SidebarProvider,
    tags: ['autodocs'],
    title: 'UI/Sidebar',
};

export default meta;
type Story = StoryObj<typeof SidebarProvider>;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const NAV_ITEMS = [
    { icon: HomeIcon, label: 'Home' },
    { badge: '3', icon: InboxIcon, label: 'Inbox' },
    { icon: SearchIcon, label: 'Search' },
    { icon: SettingsIcon, label: 'Settings' },
];

const SUB_ITEMS = ['General', 'Appearance', 'Notifications'];

function SidebarDemo({
    activeItem = 'Home',
    collapsible = 'offcanvas',
    defaultOpen = true,
    onOpenChange,
    side = 'left',
    variant = 'sidebar',
}: {
    defaultOpen?: boolean;
    collapsible?: 'offcanvas' | 'icon' | 'none';
    variant?: 'sidebar' | 'floating' | 'inset';
    side?: 'left' | 'right';
    activeItem?: string;
    onOpenChange?: (open: boolean) => void;
}) {
    return (
        <SidebarProvider defaultOpen={defaultOpen} onOpenChange={onOpenChange}>
            <Sidebar collapsible={collapsible} side={side} variant={variant}>
                <SidebarHeader>
                    <span data-testid="sidebar-brand">Acme Inc</span>
                </SidebarHeader>
                <SidebarSeparator />
                <SidebarContent>
                    <SidebarGroup>
                        <SidebarGroupLabel>Navigation</SidebarGroupLabel>
                        <SidebarGroupContent>
                            <SidebarMenu>
                                {NAV_ITEMS.map((item) => (
                                    <SidebarMenuItem key={item.label}>
                                        <SidebarMenuButton
                                            isActive={item.label === activeItem}
                                        >
                                            <item.icon />
                                            <span>{item.label}</span>
                                        </SidebarMenuButton>
                                        {item.badge && (
                                            <SidebarMenuBadge>
                                                {item.badge}
                                            </SidebarMenuBadge>
                                        )}
                                    </SidebarMenuItem>
                                ))}
                            </SidebarMenu>
                        </SidebarGroupContent>
                    </SidebarGroup>
                    <SidebarGroup>
                        <SidebarGroupLabel>Configuration</SidebarGroupLabel>
                        <SidebarGroupContent>
                            <SidebarMenu>
                                <SidebarMenuItem>
                                    <SidebarMenuButton>
                                        <SettingsIcon />
                                        <span>Preferences</span>
                                    </SidebarMenuButton>
                                    <SidebarMenuSub>
                                        {SUB_ITEMS.map((item) => (
                                            <SidebarMenuSubItem key={item}>
                                                <SidebarMenuSubButton>
                                                    {item}
                                                </SidebarMenuSubButton>
                                            </SidebarMenuSubItem>
                                        ))}
                                    </SidebarMenuSub>
                                </SidebarMenuItem>
                            </SidebarMenu>
                        </SidebarGroupContent>
                    </SidebarGroup>
                </SidebarContent>
                <SidebarFooter>
                    <SidebarMenu>
                        <SidebarMenuItem>
                            <SidebarMenuButton>
                                <UserIcon />
                                <span>Profile</span>
                            </SidebarMenuButton>
                        </SidebarMenuItem>
                    </SidebarMenu>
                </SidebarFooter>
            </Sidebar>
            <SidebarInset>
                <header
                    className={cn(
                        'border-b',
                        'flex',
                        'gap-2',
                        'h-12',
                        'items-center',
                        'px-4',
                    )}
                    data-testid="inset-header"
                >
                    <SidebarTrigger />
                    <span>Page Content</span>
                </header>
                <main
                    className={cn('flex-1', 'p-4')}
                    data-testid="page-content"
                >
                    Main content area
                </main>
            </SidebarInset>
        </SidebarProvider>
    );
}

// ---------------------------------------------------------------------------
// Stories
// ---------------------------------------------------------------------------

/** Default expanded sidebar with navigation items. */
export const Default: Story = {
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);

        // Provider wrapper is present
        const wrapper = canvasElement.querySelector(
            '[data-slot="sidebar-wrapper"]',
        );
        await expect(wrapper).toBeInTheDocument();

        // Header renders brand
        await expect(canvas.getByTestId('sidebar-brand')).toHaveTextContent(
            'Acme Inc',
        );

        // All navigation buttons render
        for (const item of NAV_ITEMS) {
            await expect(canvas.getByText(item.label)).toBeInTheDocument();
        }

        // Active item is marked
        const homeButton = canvas.getByText('Home').closest('button')!;
        await expect(homeButton).toHaveAttribute('data-active', 'true');

        // Badge renders on Inbox
        await expect(canvas.getByText('3')).toBeInTheDocument();

        // Sub-items render
        for (const sub of SUB_ITEMS) {
            await expect(canvas.getByText(sub)).toBeInTheDocument();
        }

        // Footer renders
        await expect(canvas.getByText('Profile')).toBeInTheDocument();
    },
    render: () => <SidebarDemo />,
};

/** Sidebar trigger toggles the sidebar. */
export const ToggleViaTrigger: Story = {
    play: async ({ canvasElement }) => {
        const trigger = canvasElement.querySelector(
            '[data-slot="sidebar-trigger"]',
        ) as HTMLElement;
        await expect(trigger).toBeInTheDocument();

        const sidebar = canvasElement.querySelector('[data-slot="sidebar"]');
        await expect(sidebar).toHaveAttribute('data-state', 'expanded');

        // Click to collapse
        await userEvent.click(trigger);
        await expect(sidebar).toHaveAttribute('data-state', 'collapsed');

        // Click to expand again
        await userEvent.click(trigger);
        await expect(sidebar).toHaveAttribute('data-state', 'expanded');
    },
    render: () => <SidebarDemo />,
};

/** Turns the interface to French. */
function InFrench({ children }: React.PropsWithChildren) {
    const { setLocale } = useI18N();
    React.useEffect(() => {
        setLocale('fr_FR');
    }, [setLocale]);
    return children;
}

/** In French, the trigger's name, read by screen readers, is too. */
export const TriggerInFrench: Story = {
    decorators: [
        (Story) => (
            <I18NProvider>
                <InFrench>
                    <Story />
                </InFrench>
            </I18NProvider>
        ),
    ],
    play: async ({ canvas }) => {
        await expect(
            await canvas.findByRole('button', {
                name: 'Afficher ou masquer la barre latérale',
            }),
        ).toBeInTheDocument();
    },
    render: () => <SidebarDemo />,
};

/** Sidebar starts collapsed when defaultOpen is false. */
export const DefaultCollapsed: Story = {
    play: async ({ canvasElement }) => {
        const sidebar = canvasElement.querySelector('[data-slot="sidebar"]');
        await expect(sidebar).toHaveAttribute('data-state', 'collapsed');
    },
    render: () => <SidebarDemo defaultOpen={false} />,
};

/** Sidebar on the right side. */
export const RightSide: Story = {
    play: async ({ canvasElement }) => {
        const sidebar = canvasElement.querySelector('[data-slot="sidebar"]');
        await expect(sidebar).toHaveAttribute('data-side', 'right');
    },
    render: () => <SidebarDemo side="right" />,
};

/** Floating variant adds rounded borders and shadow. */
export const FloatingVariant: Story = {
    play: async ({ canvasElement }) => {
        const sidebar = canvasElement.querySelector('[data-slot="sidebar"]');
        await expect(sidebar).toHaveAttribute('data-variant', 'floating');
    },
    render: () => <SidebarDemo variant="floating" />,
};

/** Inset variant with adjusted main content area. */
export const InsetVariant: Story = {
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);

        const sidebar = canvasElement.querySelector('[data-slot="sidebar"]');
        await expect(sidebar).toHaveAttribute('data-variant', 'inset');

        // SidebarInset content renders
        await expect(canvas.getByTestId('page-content')).toHaveTextContent(
            'Main content area',
        );
    },
    render: () => <SidebarDemo variant="inset" />,
};

/** Non-collapsible sidebar (collapsible="none"). */
export const NonCollapsible: Story = {
    play: async ({ canvasElement }) => {
        // When collapsible is none the sidebar renders without state attributes
        const sidebar = canvasElement.querySelector('[data-slot="sidebar"]');
        await expect(sidebar).toBeInTheDocument();
        await expect(sidebar).not.toHaveAttribute('data-state');
    },
    render: () => <SidebarDemo collapsible="none" />,
};

/** Icon collapse mode. */
export const IconCollapse: Story = {
    play: async ({ canvasElement }) => {
        const sidebar = canvasElement.querySelector('[data-slot="sidebar"]');
        await expect(sidebar).toHaveAttribute('data-state', 'collapsed');
        await expect(sidebar).toHaveAttribute('data-collapsible', 'icon');
    },
    render: () => <SidebarDemo collapsible="icon" defaultOpen={false} />,
};

/** Menu button sizes. */
export const MenuButtonSizes: Story = {
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);

        const small = canvas.getByText('Small').closest('button')!;
        const defaultBtn = canvas.getByText('Default').closest('button')!;
        const large = canvas.getByText('Large').closest('button')!;

        await expect(small).toHaveAttribute('data-size', 'sm');
        await expect(defaultBtn).toHaveAttribute('data-size', 'default');
        await expect(large).toHaveAttribute('data-size', 'lg');
    },
    render: () => (
        <SidebarProvider>
            <Sidebar>
                <SidebarContent>
                    <SidebarGroup>
                        <SidebarGroupContent>
                            <SidebarMenu>
                                <SidebarMenuItem>
                                    <SidebarMenuButton size="sm">
                                        <span>Small</span>
                                    </SidebarMenuButton>
                                </SidebarMenuItem>
                                <SidebarMenuItem>
                                    <SidebarMenuButton size="default">
                                        <span>Default</span>
                                    </SidebarMenuButton>
                                </SidebarMenuItem>
                                <SidebarMenuItem>
                                    <SidebarMenuButton size="lg">
                                        <span>Large</span>
                                    </SidebarMenuButton>
                                </SidebarMenuItem>
                            </SidebarMenu>
                        </SidebarGroupContent>
                    </SidebarGroup>
                </SidebarContent>
            </Sidebar>
        </SidebarProvider>
    ),
};

/** Skeleton loading state. */
export const SkeletonLoading: Story = {
    play: async ({ canvasElement }) => {
        // All skeletons render
        const skeletons = canvasElement.querySelectorAll(
            '[data-slot="sidebar-menu-skeleton"]',
        );
        await expect(skeletons).toHaveLength(3);

        // Two skeletons have icon placeholders
        const iconSkeletons = canvasElement.querySelectorAll(
            '[data-sidebar="menu-skeleton-icon"]',
        );
        await expect(iconSkeletons.length).toBe(2);
    },
    render: () => (
        <SidebarProvider>
            <Sidebar>
                <SidebarContent>
                    <SidebarGroup>
                        <SidebarGroupContent>
                            <SidebarMenu>
                                <SidebarMenuItem>
                                    <SidebarMenuSkeleton />
                                </SidebarMenuItem>
                                <SidebarMenuItem>
                                    <SidebarMenuSkeleton showIcon />
                                </SidebarMenuItem>
                                <SidebarMenuItem>
                                    <SidebarMenuSkeleton showIcon />
                                </SidebarMenuItem>
                            </SidebarMenu>
                        </SidebarGroupContent>
                    </SidebarGroup>
                </SidebarContent>
            </Sidebar>
        </SidebarProvider>
    ),
};

/** All data-slot attributes are present on sidebar sub-components. */
export const AllSlots: Story = {
    play: async ({ canvasElement }) => {
        const slots = [
            'sidebar-wrapper',
            'sidebar',
            'sidebar-header',
            'sidebar-separator',
            'sidebar-content',
            'sidebar-group',
            'sidebar-group-label',
            'sidebar-group-content',
            'sidebar-menu',
            'sidebar-menu-item',
            'sidebar-menu-button',
            'sidebar-menu-badge',
            'sidebar-menu-sub',
            'sidebar-menu-sub-item',
            'sidebar-menu-sub-button',
            'sidebar-footer',
            'sidebar-inset',
            'sidebar-trigger',
        ];

        for (const slot of slots) {
            await expect(
                canvasElement.querySelector(`[data-slot="${slot}"]`),
            ).toBeInTheDocument();
        }
    },
    render: () => <SidebarDemo />,
};
