import * as React from 'react';
import { createPortal } from 'react-dom';

import useDashboardPage from '@busypeople/ui/hooks/dashboard/use-page';
import useDashboardPanel from '@busypeople/ui/hooks/dashboard/use-panel';
import type { INavModule } from '@busypeople/ui/layout/dashboard';
import { AppSidebar, Dashboard } from '@busypeople/ui/layout/dashboard';
import { cn } from '@busypeople/ui/lib/utils';

import type { Meta, StoryObj } from '@storybook/react-vite';
import {
    Activity,
    Calendar,
    Clapperboard,
    FileText,
    Handshake,
    Folder,
    Home,
    Images,
    Inbox,
    Kanban,
    LayoutDashboard,
    ListTodo,
    Receipt,
    LogOut,
    Phone,
    Pencil,
    Settings,
    Tags,
    Wallet,
} from 'lucide-react';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';

// ---------------------------------------------------------------------------
// Test data
// ---------------------------------------------------------------------------

const modules: INavModule[] = [
    {
        icon: LayoutDashboard,
        id: 'overview',
        label: 'Overview',
        sections: [
            {
                items: [
                    { href: '/overview/home', icon: Home, label: 'Home' },
                    {
                        href: '/overview/dashboard',
                        icon: Activity,
                        label: 'Dashboard',
                    },
                    {
                        badge: '3',
                        href: '/overview/inbox',
                        icon: Inbox,
                        label: 'Inbox',
                    },
                ],
                title: 'Overview',
            },
            {
                items: [
                    {
                        badge: '5',
                        href: '/overview/tasks',
                        icon: ListTodo,
                        label: 'My Tasks',
                    },
                    {
                        href: '/overview/calendar',
                        icon: Calendar,
                        label: 'Calendar',
                    },
                ],
                title: 'Tasks',
            },
        ],
    },
    {
        icon: Handshake,
        id: 'sales',
        label: 'Sales',
        sections: [
            {
                items: [
                    {
                        href: '/sales/leads',
                        icon: Inbox,
                        label: 'Lead Inbox',
                    },
                    { href: '/sales/quotes', icon: FileText, label: 'Quotes' },
                    {
                        href: '/sales/bookings',
                        icon: Calendar,
                        label: 'Bookings',
                    },
                ],
                title: 'Pipeline',
            },
            {
                items: [
                    {
                        href: '/sales/dashboard',
                        icon: Activity,
                        label: 'Sales Dashboard',
                    },
                ],
                title: 'Reports',
            },
        ],
    },
    {
        icon: Clapperboard,
        id: 'production',
        label: 'Production',
        sections: [
            {
                items: [
                    {
                        href: '/production/shoots',
                        icon: Kanban,
                        label: 'Shoots Board',
                    },
                    {
                        href: '/production/shots',
                        icon: ListTodo,
                        label: 'Shot Lists',
                    },
                ],
                title: 'Pipeline',
            },
            {
                items: [
                    {
                        href: '/production/assignments',
                        icon: Inbox,
                        label: 'Assignments',
                    },
                ],
                title: 'Crew',
            },
        ],
    },
    {
        icon: Images,
        id: 'deliverables',
        label: 'Deliverables',
        sections: [
            {
                items: [
                    {
                        href: '/deliverables/galleries',
                        icon: Images,
                        label: 'All Galleries',
                    },
                    {
                        badge: '2',
                        href: '/deliverables/approvals',
                        icon: Inbox,
                        label: 'Approvals',
                    },
                ],
                title: 'Galleries',
            },
            {
                items: [
                    {
                        href: '/deliverables/downloads',
                        icon: FileText,
                        label: 'Download Center',
                    },
                ],
                title: 'Exports',
            },
        ],
    },
    {
        icon: Wallet,
        id: 'finance',
        label: 'Finance',
        sections: [
            {
                items: [
                    {
                        href: '/finance/invoices',
                        icon: Receipt,
                        label: 'Invoices',
                    },
                    {
                        href: '/finance/payments',
                        icon: Wallet,
                        label: 'Payments',
                    },
                ],
                title: 'Billing',
            },
            {
                items: [{ href: '/finance/pnl', icon: Activity, label: 'P&L' }],
                title: 'Reports',
            },
        ],
    },
];

const logOut = fn();

const settings: INavModule = {
    icon: Settings,
    id: 'settings',
    label: 'Settings',
    sections: [
        {
            items: [
                { href: '/preferences', icon: Settings, label: 'Preferences' },
            ],
            title: 'Account',
        },
        { items: [{ icon: LogOut, label: 'Log out', onClick: logOut }] },
    ],
};

const NoNavigateLink = React.forwardRef<
    HTMLAnchorElement,
    React.ComponentPropsWithRef<'a'>
>(({ onClick, ...props }, ref) => (
    <a
        ref={ref}
        {...props}
        onClick={(e) => {
            e.preventDefault();
            onClick?.(e);
        }}
    />
));
NoNavigateLink.displayName = 'NoNavigateLink';

// ---------------------------------------------------------------------------
// Meta
// ---------------------------------------------------------------------------

const meta: Meta<typeof Dashboard> = {
    args: {
        children: 'Dashboard content goes here',
        linkComponent: NoNavigateLink,
        modules,
        settings,
    },
    component: Dashboard,
    parameters: {
        layout: 'fullscreen',
    },
    tags: ['autodocs'],
    title: 'Layout/Dashboard',
};

export default meta;
type Story = StoryObj<typeof Dashboard>;

// ---------------------------------------------------------------------------
// Stories
// ---------------------------------------------------------------------------

/** Default dashboard layout with the first module selected. */
export const Default: Story = {
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);

        // Sidebar wrapper renders
        const wrapper = canvasElement.querySelector(
            '[data-slot="sidebar-wrapper"]',
        );
        await expect(wrapper).toBeInTheDocument();

        // All five module icons are rendered in the icon rail
        const navButtons = canvasElement.querySelectorAll(
            '[data-sidebar="menu-button"]',
        );
        await expect(navButtons.length).toBeGreaterThanOrEqual(5);

        // First module (Overview) is active by default
        const overviewButton = canvas.getAllByText('Overview')[0];
        const button = overviewButton.closest(
            '[data-sidebar="menu-button"]',
        ) as HTMLElement;
        await expect(button).toHaveAttribute('data-active', 'true');

        // Module content panel shows the active module label
        await expect(
            canvas.getAllByText('Overview').length,
        ).toBeGreaterThanOrEqual(1);

        // No page header here: no colour wash either (it only sits
        // behind a header).
        await expect(
            canvasElement.querySelector('[data-slot="dashboard-wash"]'),
        ).toBeNull();
    },
};

/** Clicking a module in the icon rail switches the active panel. */
export const SwitchModule: Story = {
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);

        // Click the "Sales" module icon
        const salesButton = canvas
            .getAllByText('Sales')[0]
            .closest('[data-sidebar="menu-button"]') as HTMLElement;
        await userEvent.click(salesButton);

        // Sales is now active
        await expect(salesButton).toHaveAttribute('data-active', 'true');

        // Content panel updates to show Sales sections
        await expect(canvas.getByText('Pipeline')).toBeInTheDocument();
        await expect(canvas.getByText('Lead Inbox')).toBeInTheDocument();
    },
};

/** Sidebar can be collapsed and expanded via the trigger button. */
export const ToggleSidebar: Story = {
    play: async ({ canvasElement }) => {
        // Find a visible trigger (in the content panel header)
        const triggers = canvasElement.querySelectorAll(
            '[data-slot="sidebar-trigger"]',
        );
        const trigger = Array.from(triggers).find(
            (el) => (el as HTMLElement).offsetParent !== null,
        ) as HTMLElement;
        await expect(trigger).toBeInTheDocument();

        const sidebar = canvasElement.querySelector('[data-slot="sidebar"]');
        await expect(sidebar).toHaveAttribute('data-state', 'expanded');

        // Collapse
        await userEvent.click(trigger);
        await expect(sidebar).toHaveAttribute('data-state', 'collapsed');

        // Expand
        await userEvent.click(trigger);
        await expect(sidebar).toHaveAttribute('data-state', 'expanded');
    },
};

/**
 * A module picked in the rail while the sidebar is folded goes to its first
 * page and keeps the sidebar folded.
 */
export const SwitchModuleWhileCollapsed: Story = {
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        const trigger = Array.from(
            canvasElement.querySelectorAll('[data-slot="sidebar-trigger"]'),
        ).find(
            (el) => (el as HTMLElement).offsetParent !== null,
        ) as HTMLElement;
        const sidebar = canvasElement.querySelector('[data-slot="sidebar"]');

        await userEvent.click(trigger);
        await expect(sidebar).toHaveAttribute('data-state', 'collapsed');

        const salesButton = canvas
            .getAllByText('Sales')[0]
            .closest('[data-sidebar="menu-button"]') as HTMLElement;
        await userEvent.click(salesButton);

        await expect(salesButton).toHaveAttribute('data-active', 'true');
        await expect(sidebar).toHaveAttribute('data-state', 'collapsed');
    },
};

/**
 * The desktop sidebar's edge resizes it: arrow keys, dragging (within its
 * bounds), a double click back to the default; kept on the browser.
 */
export const ResizesSidebar: Story = {
    beforeEach: () => {
        localStorage.removeItem('busypeople-sidebar-width');
        return () => localStorage.removeItem('busypeople-sidebar-width');
    },
    play: async ({ canvasElement }) => {
        const handle = canvasElement.querySelector<HTMLElement>(
            '[data-slot="sidebar-resizer"]',
        )!;
        const wrapper = canvasElement.querySelector<HTMLElement>(
            '[data-slot="sidebar-wrapper"]',
        )!;
        const width = () => wrapper.style.getPropertyValue('--sidebar-width');
        await expect(handle).toHaveAttribute('role', 'separator');
        await expect(width()).toBe('350px');

        // Keys: 16 pixels a press.
        handle.focus();
        await userEvent.keyboard('{ArrowRight}{ArrowRight}');
        await expect(handle).toHaveAttribute('aria-valuenow', '382');
        await expect(width()).toBe('382px');
        await expect(localStorage.getItem('busypeople-sidebar-width')).toBe(
            '382',
        );

        // Dragging, no wider than its bound.
        await userEvent.pointer([
            {
                coords: { clientX: 382, clientY: 200 },
                keys: '[MouseLeft>]',
                target: handle,
            },
            { coords: { clientX: 450, clientY: 200 }, target: handle },
            { keys: '[/MouseLeft]', target: handle },
        ]);
        await expect(width()).toBe('450px');
        await waitFor(() =>
            expect(localStorage.getItem('busypeople-sidebar-width')).toBe(
                '450',
            ),
        );
        await userEvent.pointer([
            {
                coords: { clientX: 450, clientY: 200 },
                keys: '[MouseLeft>]',
                target: handle,
            },
            { coords: { clientX: 2000, clientY: 200 }, target: handle },
            { keys: '[/MouseLeft]', target: handle },
        ]);
        await expect(width()).toBe('600px');

        // A double click: the default, forgotten.
        await userEvent.dblClick(handle);
        await expect(width()).toBe('350px');
        await waitFor(() =>
            expect(localStorage.getItem('busypeople-sidebar-width')).toBeNull(),
        );
    },
};

/**
 * In a narrow sidebar, a long label is cut short with an ellipsis, and its
 * count stays in view.
 */
export const LongLabelsKeepCounts: Story = {
    args: {
        modules: [
            {
                ...modules[0],
                sections: [
                    {
                        items: [
                            {
                                badge: '12',
                                href: '/overview/long',
                                icon: Inbox,
                                label: 'someone.with.a.very.long.address@example.com',
                            },
                        ],
                        title: 'Direct messages',
                    },
                ],
            },
            ...modules.slice(1),
        ],
    },
    beforeEach: () => {
        localStorage.setItem('busypeople-sidebar-width', '260');
        return () => localStorage.removeItem('busypeople-sidebar-width');
    },
    play: async ({ canvas, canvasElement }) => {
        const label = canvas.getByText(
            'someone.with.a.very.long.address@example.com',
        );
        // Cut short: its text is wider than the room it has.
        await expect(label).toHaveClass('truncate');
        await expect(label.scrollWidth).toBeGreaterThan(label.clientWidth);
        // Its count, before the sidebar's visible edge.
        const badge = canvas.getByText('12');
        const edge = canvasElement
            .querySelector('[data-slot="sidebar-container"]')!
            .getBoundingClientRect().right;
        await expect(badge.getBoundingClientRect().right).toBeLessThanOrEqual(
            edge,
        );
    },
};

/** Badge counts are visible on items that have them. */
export const BadgesVisible: Story = {
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);

        // Overview module has badges: Inbox (3), My Tasks (5)
        await expect(canvas.getByText('3')).toBeInTheDocument();
        await expect(canvas.getByText('5')).toBeInTheDocument();
    },
};

/**
 * Preferences and log out live in their own Settings menu, pinned to the
 * bottom of the rail, not under every module.
 */
export const SettingsMenu: Story = {
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);

        // The Overview menu doesn't list them.
        await expect(canvas.queryByText('Preferences')).toBeNull();
        await expect(canvas.queryByText('Log out')).toBeNull();

        // The gear sits in the rail's footer, after the modules.
        const gear = canvas
            .getAllByText('Settings')[0]
            .closest('[data-sidebar="menu-button"]') as HTMLElement;
        await expect(
            gear.closest('[data-sidebar="footer"]'),
        ).toBeInTheDocument();

        await userEvent.click(gear);
        await expect(gear).toHaveAttribute('data-active', 'true');
        await expect(canvas.getByText('Account')).toBeInTheDocument();
        await expect(canvas.getByText('Preferences')).toBeInTheDocument();

        await userEvent.click(canvas.getByText('Log out'));
        await expect(logOut).toHaveBeenCalled();
    },
};

const chatModules: INavModule[] = [
    {
        dot: true,
        icon: Inbox,
        id: 'chats',
        label: 'Chats',
        sections: [
            {
                items: [
                    {
                        badge: '3',
                        href: '/chats/a',
                        icon: Home,
                        key: 'a',
                        label: 'Ada',
                    },
                    // Same label, told apart by key.
                    {
                        dot: 'Unread thread replies',
                        href: '/chats/b',
                        icon: Home,
                        key: 'b',
                        label: 'Ada',
                    },
                    // Everything at once: room for it all.
                    {
                        badge: '2',
                        badgeLabel: '2 unread messages',
                        call: { icon: Phone, label: 'Call in progress' },
                        dot: 'Unread thread replies',
                        draft: 'Unsent draft',
                        href: '/chats/d',
                        icon: Home,
                        key: 'd',
                        label: 'Bo',
                    },
                    // A name too long: the marks give way to it.
                    {
                        call: { icon: Phone, label: 'Call in progress' },
                        dot: 'Unread thread replies',
                        draft: 'Unsent draft',
                        href: '/chats/e',
                        icon: Home,
                        key: 'e',
                        label: 'A channel whose name goes on and on and on',
                    },
                ],
                title: 'Direct messages',
            },
            {
                collapsible: true,
                items: [{ href: '/chats/c', icon: Home, label: 'Old project' }],
                title: 'Archived',
            },
        ],
    },
];

/**
 * A module can carry a dot on its rail icon, and a section can be folded
 * under its title.
 */
export const DotAndCollapsedSection: Story = {
    args: { modules: chatModules },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await expect(
            canvasElement.querySelector('[data-slot="rail-dot"]'),
        ).toBeInTheDocument();
        await expect(canvas.getAllByText('Ada')).toHaveLength(2);
        // A dot where the badge goes, named for screen readers.
        await expect(
            canvas.getAllByRole('img', { name: 'Unread thread replies' })[0],
        ).toBeInTheDocument();
        // With room: the count, the call, the new replies and the draft;
        // a name too long keeps none of them.
        const bo = canvas.getByRole('link', { name: /Bo/ });
        await expect(within(bo).getByText('2')).toBeInTheDocument();
        for (const name of [
            'Call in progress',
            'Unread thread replies',
            'Unsent draft',
        ]) {
            await expect(
                within(bo).getByRole('img', { name }),
            ).toBeInTheDocument();
        }
        // Each says what it is on hover.
        const body = within(canvasElement.ownerDocument.body);
        await userEvent.hover(
            within(bo).getByRole('img', { name: 'Unsent draft' }),
        );
        await expect(
            await body.findByRole('tooltip', { name: 'Unsent draft' }),
        ).toBeInTheDocument();
        await userEvent.hover(within(bo).getByText('2'));
        await expect(
            await body.findByRole('tooltip', { name: '2 unread messages' }),
        ).toBeInTheDocument();
        const long = canvas.getByRole('link', { name: /goes on and on/ });
        await expect(within(long).queryAllByRole('img')).toHaveLength(0);
        await expect(canvas.queryByText('Old project')).toBeNull();
        await userEvent.click(canvas.getByRole('button', { name: 'Archived' }));
        await expect(await canvas.findByText('Old project')).toBeVisible();
    },
};

/**
 * A module's activePrefix opens it on its pages even without an item for
 * them (a chat not in the list).
 */
export const ModuleOpensOnItsPaths: Story = {
    args: {
        currentLocation: '/chats/unlisted',
        modules: [modules[0], { ...chatModules[0], activePrefix: '/chats' }],
    },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await expect(
            await canvas.findByText('Direct messages'),
        ).toBeInTheDocument();
        await expect(menuButton(canvasElement, 'Chats')).toHaveAttribute(
            'data-active',
            'true',
        );
    },
};

/**
 * Instance mode: a warm tint and a coral line behind the header, the active
 * module in coral in the rail, and a warning under the title.
 */
export const AdminMode: Story = {
    play: async ({ canvas, canvasElement }) => {
        const wrapper = canvasElement.querySelector(
            '[data-slot="sidebar-wrapper"]',
        );
        await expect(wrapper).toHaveAttribute('data-admin', 'true');
        await expect(
            await canvas.findByText(
                'Applies to every workspace on this server.',
            ),
        ).toBeVisible();
        // The coral line along the panel's top.
        const wash = canvasElement.querySelector(
            '[data-slot="dashboard-wash"]',
        )!;
        await expect(getComputedStyle(wash, '::before').height).toBe('2px');
        // The tint, not the glows.
        await expect(getComputedStyle(wash).backgroundImage).not.toContain(
            'radial-gradient',
        );
        // The active module, in the signal colour (not the sidebar's).
        const active = canvasElement.querySelector<HTMLElement>(
            '[data-rail-module][data-active="true"]',
        )!;
        const signal = getComputedStyle(wrapper!)
            .getPropertyValue('--admin-signal')
            .trim();
        await expect(getComputedStyle(active).color).toBe(`oklch(${signal})`);
    },
    render: () => (
        <Dashboard
            admin
            linkComponent={NoNavigateLink}
            modules={modules}
            settings={settings}
        >
            <PageWithMetadata title="Settings" />
        </Dashboard>
    ),
};

/** AppSidebar is exported separately for composition. */
export const AppSidebarExported: Story = {
    play: async () => {
        await expect(AppSidebar).toBeDefined();
        await expect(typeof AppSidebar).toBe('function');
    },
};

/** When currentLocation is set, the matching nav item is highlighted via longest-prefix match. */
export const ActiveFromLocation: Story = {
    args: {
        currentLocation: '/overview/home',
    },
    play: async ({ canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);

        // "Home" link should be active since currentLocation matches its href
        const homeLink = body
            .getAllByText('Home')[0]
            .closest('[data-sidebar="menu-button"]') as HTMLElement;
        await expect(homeLink).toHaveAttribute('data-active', 'true');

        // "Dashboard" link should not be active
        const dashboardLink = body
            .getAllByText('Dashboard')[0]
            .closest('[data-sidebar="menu-button"]') as HTMLElement;
        await expect(dashboardLink).not.toHaveAttribute('data-active', 'true');
    },
};

/** Longest-prefix matching: /overview/home/details activates /overview/home, not /overview. */
export const ActiveLongestPrefixMatch: Story = {
    args: {
        currentLocation: '/overview/home/details',
    },
    play: async ({ canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);

        // /overview/home is the longest prefix match for /overview/home/details
        const homeLink = body
            .getAllByText('Home')[0]
            .closest('[data-sidebar="menu-button"]') as HTMLElement;
        await expect(homeLink).toHaveAttribute('data-active', 'true');

        // /overview/dashboard should not match
        const dashboardLink = body
            .getAllByText('Dashboard')[0]
            .closest('[data-sidebar="menu-button"]') as HTMLElement;
        await expect(dashboardLink).not.toHaveAttribute('data-active', 'true');
    },
};

const projectModules: INavModule[] = [
    {
        icon: LayoutDashboard,
        id: 'projects',
        label: 'Projects',
        sections: [
            {
                items: [
                    {
                        activePrefix: '/projects/a',
                        href: '/projects/a/kanban',
                        icon: Home,
                        label: 'Project A',
                    },
                    { href: '/projects/b', icon: Activity, label: 'Project B' },
                ],
            },
        ],
    },
];

const menuButton = (canvasElement: HTMLElement, label: string) =>
    within(canvasElement.ownerDocument.body)
        .getAllByText(label)[0]
        .closest('[data-sidebar="menu-button"]') as HTMLElement;

/**
 * Tools (a workspace admin's): pinned above the settings in the rail, and
 * active on their pages.
 */
export const ToolsAboveSettings: Story = {
    args: {
        currentLocation: '/workspace/settings',
        tools: {
            icon: Settings,
            id: 'workspace-admin',
            label: 'Workspace',
            sections: [
                {
                    items: [
                        {
                            href: '/workspace/settings',
                            icon: Settings,
                            label: 'Workspace settings',
                        },
                    ],
                },
            ],
        },
    },
    play: async ({ canvasElement }) => {
        const rail = [
            ...canvasElement.ownerDocument.querySelectorAll(
                '[data-rail-module]',
            ),
        ].map((b) => b.getAttribute('aria-label'));
        // The last two: the tools, then the settings.
        await expect(rail.slice(-2)).toEqual(['Workspace', 'Settings']);
        await expect(
            menuButton(canvasElement, 'Workspace settings'),
        ).toHaveAttribute('data-active', 'true');
    },
};

/** activePrefix: a link to /projects/a/kanban stays active on any /projects/a page. */
export const ActiveFromPrefix: Story = {
    args: {
        currentLocation: '/projects/a/tasks',
        modules: projectModules,
    },
    play: async ({ canvasElement }) => {
        const projectA = menuButton(canvasElement, 'Project A');
        await expect(projectA).toHaveAttribute('data-active', 'true');
        await expect(projectA).toHaveAttribute('href', '/projects/a/kanban');
        await expect(
            menuButton(canvasElement, 'Project B'),
        ).not.toHaveAttribute('data-active', 'true');
    },
};

/**
 * activePrefix matches whole path segments: /projects/a is not active on
 * /projects/ab, a project whose slug only starts the same.
 */
export const PrefixMatchesWholeSegments: Story = {
    args: {
        currentLocation: '/projects/ab/tasks',
        modules: projectModules,
    },
    play: async ({ canvasElement }) => {
        await expect(
            menuButton(canvasElement, 'Project A'),
        ).not.toHaveAttribute('data-active', 'true');
    },
};

/** Without currentLocation, no nav items are highlighted as active. */
export const NoActiveWithoutLocation: Story = {
    play: async ({ canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);

        // Module rail items carry aria-label (their module name); nav items
        // inside the content panel do not. Filter to nav items only — the
        // rail intentionally highlights the default-selected module.
        const activeNavItems = body
            .queryAllByRole('link')
            .filter(
                (el) =>
                    !el.hasAttribute('aria-label') &&
                    el
                        .closest('[data-sidebar="menu-button"]')
                        ?.getAttribute('data-active') === 'true',
            );
        await expect(activeNavItems.length).toBe(0);
    },
};

/** Custom link component is used for all navigation links. */
export const CustomLinkComponent: Story = {
    args: {
        linkComponent: (props: React.ComponentPropsWithRef<'a'>) => (
            <a data-custom-link {...props} />
        ),
    },
    play: async ({ canvasElement }) => {
        const customLinks =
            canvasElement.querySelectorAll('[data-custom-link]');
        await expect(customLinks.length).toBeGreaterThanOrEqual(1);
    },
};

// ---------------------------------------------------------------------------
// Page metadata via useDashboardPage
// ---------------------------------------------------------------------------

const PageWithMetadata = ({
    actions,
    breadcrumb,
    description,
    title,
    views,
}: {
    actions?: { href?: string; label: string }[];
    breadcrumb?: {
        copy?: string;
        href?: string;
        icon?: React.ComponentType<{ className?: string }>;
        label: string;
    }[];
    description?: string;
    title?: string;
    views?: { active?: boolean; href: string; label: string }[];
}) => {
    useDashboardPage({ actions, breadcrumb, description, title, views });
    return <div data-testid="page-body">Body content</div>;
};

/** A page's views: a switch beside the title, the current one marked. */
export const PageViewsSwitch: Story = {
    play: async ({ canvas }) => {
        const views = await canvas.findByRole('navigation', { name: 'Views' });
        await expect(
            within(views).getByRole('link', { name: 'List' }),
        ).toHaveAttribute('aria-current', 'page');
        const code = within(views).getByRole('link', { name: 'Code' });
        await expect(code).not.toHaveAttribute('aria-current');
        await expect(code).toHaveAttribute('href', '/settings?view=code');
    },
    render: () => (
        <Dashboard
            linkComponent={NoNavigateLink}
            modules={modules}
            settings={settings}
        >
            <PageWithMetadata
                title="Settings"
                views={[
                    { active: true, href: '/settings', label: 'List' },
                    { href: '/settings?view=code', label: 'Code' },
                ]}
            />
        </Dashboard>
    ),
};

/** A child calling `useDashboardPage` populates the dashboard header. */
export const PageMetadataRenders: Story = {
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);

        // Title and description are rendered.
        await expect(
            canvas.getByRole('heading', { level: 1, name: 'My Page' }),
        ).toBeInTheDocument();
        await expect(
            canvas.getByText('A short page description.'),
        ).toBeInTheDocument();

        // Breadcrumb segments are rendered.
        const nav = canvas.getByRole('navigation', { name: 'Breadcrumb' });
        await expect(nav).toBeInTheDocument();
        await expect(within(nav).getByText('Home')).toBeInTheDocument();
        await expect(within(nav).getByText('My Page')).toBeInTheDocument();

        // Last segment is plain text (not a link).
        await expect(
            within(nav).queryByRole('link', { name: 'My Page' }),
        ).not.toBeInTheDocument();
        // Earlier segments are links.
        await expect(
            within(nav).getByRole('link', { name: 'Home' }),
        ).toBeInTheDocument();

        // Action button is rendered.
        await expect(
            canvas.getByRole('link', { name: 'Create' }),
        ).toBeInTheDocument();

        // Body still renders below the header.
        await expect(canvas.getByTestId('page-body')).toBeInTheDocument();
        // Not in instance mode: no warning.
        await expect(
            canvas.queryByText('Applies to every workspace on this server.'),
        ).not.toBeInTheDocument();
    },
    render: () => (
        <Dashboard
            linkComponent={NoNavigateLink}
            modules={modules}
            settings={settings}
        >
            <PageWithMetadata
                actions={[{ href: '/new', label: 'Create' }]}
                breadcrumb={[
                    { href: '/', label: 'Home' },
                    { label: 'My Page' },
                ]}
                description="A short page description."
                title="My Page"
            />
        </Dashboard>
    ),
};

/** Segments with an icon show it before their label, links or not. */
export const BreadcrumbIcons: Story = {
    play: async ({ canvasElement }) => {
        const nav = within(canvasElement).getByRole('navigation', {
            name: 'Breadcrumb',
        });
        const home = within(nav).getByRole('link', { name: 'Home' });
        await expect(home.querySelector('svg')).not.toBeNull();
        await expect(
            within(nav)
                .getByText('Website')
                .closest('[aria-current]')
                ?.querySelector('svg'),
        ).not.toBeNull();
        // Without one, none.
        await expect(
            within(nav)
                .getByRole('link', { name: 'Projects' })
                .querySelector('svg'),
        ).toBeNull();
    },
    render: () => (
        <Dashboard
            linkComponent={NoNavigateLink}
            modules={modules}
            settings={settings}
        >
            <PageWithMetadata
                breadcrumb={[
                    { href: '/', icon: Home, label: 'Home' },
                    { href: '/projects', label: 'Projects' },
                    { icon: Folder, label: 'Website' },
                ]}
                title="Website"
            />
        </Dashboard>
    ),
};

/**
 * A breadcrumb segment with `copy` copies it to the clipboard on click, and
 * its tooltip confirms it.
 */
export const BreadcrumbCopiesOnClick: Story = {
    play: async ({ canvasElement }) => {
        const writeText = fn().mockResolvedValue(undefined);
        Object.defineProperty(navigator, 'clipboard', {
            configurable: true,
            value: { writeText },
        });
        const canvas = within(canvasElement);
        const nav = canvas.getByRole('navigation', { name: 'Breadcrumb' });

        await userEvent.click(within(nav).getByRole('button', { name: '#12' }));

        await expect(writeText).toHaveBeenCalledWith('#12');
        const body = within(canvasElement.ownerDocument.body);
        await waitFor(() =>
            expect(body.getAllByText('Copied!')[0]).toBeInTheDocument(),
        );
    },
    render: () => (
        <Dashboard
            linkComponent={NoNavigateLink}
            modules={modules}
            settings={settings}
        >
            <PageWithMetadata
                breadcrumb={[
                    { href: '/', label: 'Home' },
                    { copy: '#12', label: '#12' },
                ]}
                title="Task"
            />
        </Dashboard>
    ),
};

/**
 * Content wider than the screen scrolls inside itself: the page keeps the
 * window's width.
 */
export const WideContentScrollsItself: Story = {
    play: async ({ canvasElement }) => {
        const doc = canvasElement.ownerDocument;
        const main = doc.querySelector('main') as HTMLElement;
        const scroller = within(canvasElement).getByTestId('wide-scroller');
        await expect(main.getBoundingClientRect().right).toBeLessThanOrEqual(
            doc.documentElement.clientWidth + 1,
        );
        await expect(scroller.scrollWidth).toBeGreaterThan(
            scroller.clientWidth,
        );
    },
    render: () => (
        <Dashboard
            linkComponent={NoNavigateLink}
            modules={modules}
            settings={settings}
        >
            <div className={cn('overflow-x-auto')} data-testid="wide-scroller">
                <div className={cn('h-10', 'w-[4000px]')} />
            </div>
        </Dashboard>
    ),
};

/** When no metadata is set, the page header is hidden. */
export const PageHeaderHiddenByDefault: Story = {
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);

        // No h1 in the canvas (the icon-rail label is a span, not an h1).
        await expect(canvas.queryByRole('heading', { level: 1 })).toBeNull();

        // No breadcrumb either.
        await expect(
            canvas.queryByRole('navigation', { name: 'Breadcrumb' }),
        ).toBeNull();
    },
    render: () => (
        <Dashboard
            linkComponent={NoNavigateLink}
            modules={modules}
            settings={settings}
        >
            <div data-testid="page-body">Body without metadata</div>
        </Dashboard>
    ),
};

/** A bare page with its own navigation in the panel's slot. */
const PageWithPanel = () => {
    const panel = useDashboardPanel();
    useDashboardPage({ bare: true, title: 'Bare page' });
    return (
        <>
            {panel &&
                createPortal(
                    <nav aria-label="Page navigation">Tree goes here</nav>,
                    panel,
                )}
            <header data-testid="own-header">Own header</header>
        </>
    );
};

/**
 * A module with a `slot` lets a page render into the panel (the documents'
 * tree); a bare page draws its own header, without the dashboard's.
 */
export const PanelSlotAndBarePage: Story = {
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        const nav = await canvas.findByRole('navigation', {
            name: 'Page navigation',
        });
        await expect(
            nav.closest('[data-slot="module-panel-slot"]'),
        ).not.toBeNull();
        await expect(canvas.getByTestId('own-header')).toBeVisible();
        // No dashboard header nor glow; the title still names the window.
        await expect(
            canvas.queryByRole('heading', { level: 1, name: 'Bare page' }),
        ).toBeNull();
        await expect(
            canvasElement.querySelector('[data-slot="dashboard-wash"]'),
        ).toBeNull();
        await waitFor(() =>
            // Its whole path: the workspace, the module, the page.
            expect(document.title).toBe(
                'BusyPeople > Acme > Overview > Bare page',
            ),
        );
    },
    render: () => (
        <Dashboard
            linkComponent={NoNavigateLink}
            modules={[{ ...modules[0], slot: true }, ...modules.slice(1)]}
            settings={settings}
            titleTrail={['Acme']}
        >
            <PageWithPanel />
        </Dashboard>
    ),
};

/** Called by the compact page's Edit project action. */
const onEdit = fn();

/** A page asking for the slim header, with two actions. */
const CompactPage = () => {
    useDashboardPage({
        actions: [
            { href: '/labels', icon: Tags, label: 'Labels' },
            { icon: Pencil, label: 'Edit project', onClick: onEdit },
        ],
        breadcrumb: [{ href: '/', label: 'Home' }, { label: 'Website' }],
        compact: true,
        description: 'Not shown when compact.',
        title: 'Website',
    });
    return <div data-testid="page-body">Body</div>;
};

/**
 * A compact page: its breadcrumb and its actions as named icons on one
 * line, without the title nor description, over the same glow.
 */
export const CompactHeader: Story = {
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        const nav = await canvas.findByRole('navigation', {
            name: 'Breadcrumb',
        });
        await expect(within(nav).getByText('Website')).toBeVisible();
        await expect(
            canvas.queryByRole('heading', { level: 1, name: 'Website' }),
        ).toBeNull();
        await expect(canvas.queryByText('Not shown when compact.')).toBeNull();
        // The page's colours stay behind it, out of the way, and stop where
        // the header ends.
        const wash = canvasElement.querySelector<HTMLElement>(
            '[data-slot="dashboard-wash"]',
        );
        await expect(wash).toHaveAttribute('aria-hidden');
        await expect(wash).toHaveClass('pointer-events-none');
        const header = nav.closest('[class*="flex-col"]') as HTMLElement;
        await waitFor(() =>
            expect(wash?.offsetHeight).toBe(
                header.offsetTop + header.offsetHeight,
            ),
        );
        await expect(
            canvas.getByRole('link', { name: 'Labels' }),
        ).toHaveAttribute('href', '/labels');
        await userEvent.click(
            canvas.getByRole('button', { name: 'Edit project' }),
        );
        await expect(onEdit).toHaveBeenCalled();
    },
    render: () => (
        <Dashboard
            linkComponent={NoNavigateLink}
            modules={modules}
            settings={settings}
        >
            <CompactPage />
        </Dashboard>
    ),
};

/** A page whose action changes its label when used. */
const TogglePage = () => {
    const [on, setOn] = React.useState(false);
    useDashboardPage({
        actions: [
            {
                id: 'favorite',
                label: on ? 'Remove from favorites' : 'Add to favorites',
                onClick: () => setOn(!on),
            },
        ],
        title: 'Website',
    });
    return <div data-testid="page-body">Body</div>;
};

/** An action named by its id keeps its focus when its label changes. */
export const ToggledActionKeepsFocus: Story = {
    play: async ({ canvas }) => {
        const add = await canvas.findByRole('button', {
            name: 'Add to favorites',
        });
        add.focus();
        await userEvent.keyboard('{Enter}');
        const remove = await canvas.findByRole('button', {
            name: 'Remove from favorites',
        });
        await expect(remove).toHaveFocus();
        await userEvent.keyboard('{Enter}');
        await expect(
            await canvas.findByRole('button', { name: 'Add to favorites' }),
        ).toHaveFocus();
    },
    render: () => (
        <Dashboard
            linkComponent={NoNavigateLink}
            modules={modules}
            settings={settings}
        >
            <TogglePage />
        </Dashboard>
    ),
};

/**
 * A list of toggles (projects shown in a calendar): how many are on after
 * its title, what for under it, each a box ticked while on.
 */
export const ToggleItems: Story = {
    args: {
        modules: [
            {
                ...modules[0],
                sections: [
                    {
                        count: { label: '1 project shown', value: 1 },
                        description: 'Show their dates in your calendar.',
                        items: [
                            {
                                icon: Kanban,
                                key: 'on',
                                label: 'Website',
                                onClick: () => undefined,
                                pressed: true,
                            },
                            {
                                icon: Kanban,
                                key: 'off',
                                label: 'Mobile app',
                                onClick: () => undefined,
                                pressed: false,
                            },
                        ],
                        title: 'Projects',
                    },
                ],
            },
            ...modules.slice(1),
        ],
    },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await expect(
            await canvas.findByText('Show their dates in your calendar.'),
        ).toBeVisible();
        // How many are on, after the title, named.
        await expect(
            canvas.getByRole('img', { name: '1 project shown' }),
        ).toHaveTextContent('1');
        const on = canvas.getByRole('button', { name: 'Website' });
        const off = canvas.getByRole('button', { name: 'Mobile app' });
        await expect(on).toHaveAttribute('aria-pressed', 'true');
        await expect(off).toHaveAttribute('aria-pressed', 'false');
        // A box each, ticked on the one shown only.
        const box = (el: HTMLElement) =>
            el.querySelector('[data-slot="nav-toggle-box"]');
        await expect(box(on)?.querySelector('svg')).not.toBeNull();
        await expect(box(off)).not.toBeNull();
        await expect(box(off)?.querySelector('svg')).toBeNull();
    },
};
