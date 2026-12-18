import {
    Menubar,
    MenubarCheckboxItem,
    MenubarContent,
    MenubarGroup,
    MenubarItem,
    MenubarLabel,
    MenubarMenu,
    MenubarRadioGroup,
    MenubarRadioItem,
    MenubarSeparator,
    MenubarShortcut,
    MenubarSub,
    MenubarSubContent,
    MenubarSubTrigger,
    MenubarTrigger,
} from '@busypeople/ui/components/menubar';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, within } from 'storybook/test';

const meta: Meta<typeof Menubar> = {
    component: Menubar,
    tags: ['autodocs'],
    title: 'UI/Menubar',
};

export default meta;
type Story = StoryObj<typeof Menubar>;

export const Default: Story = {
    play: async function ({ canvas }) {
        const menubar = canvas.getByRole('menubar');

        await expect(menubar).toBeInTheDocument();
        await expect(menubar).toHaveAttribute('data-slot', 'menubar');
    },
    render: () => (
        <Menubar>
            <MenubarMenu>
                <MenubarTrigger>File</MenubarTrigger>
                <MenubarContent>
                    <MenubarItem>New File</MenubarItem>
                    <MenubarItem>Open</MenubarItem>
                    <MenubarSeparator />
                    <MenubarItem>Save</MenubarItem>
                </MenubarContent>
            </MenubarMenu>
            <MenubarMenu>
                <MenubarTrigger>Edit</MenubarTrigger>
                <MenubarContent>
                    <MenubarItem>Undo</MenubarItem>
                    <MenubarItem>Redo</MenubarItem>
                </MenubarContent>
            </MenubarMenu>
        </Menubar>
    ),
};

export const WithShortcuts: Story = {
    play: async function ({ canvas, canvasElement }) {
        const trigger = canvas.getByRole('menuitem', { name: 'File' });

        await userEvent.click(trigger);

        const body = within(canvasElement.ownerDocument.body);
        const newFile = body.getByText('New File');

        await expect(newFile).toBeInTheDocument();
        await expect(
            newFile.closest('[data-slot="menubar-item"]'),
        ).toBeInTheDocument();

        const shortcut = body.getByText('⌘N');

        await expect(shortcut).toBeInTheDocument();
        await expect(shortcut).toHaveAttribute('data-slot', 'menubar-shortcut');
    },
    render: () => (
        <Menubar>
            <MenubarMenu>
                <MenubarTrigger>File</MenubarTrigger>
                <MenubarContent>
                    <MenubarItem>
                        New File <MenubarShortcut>⌘N</MenubarShortcut>
                    </MenubarItem>
                    <MenubarItem>
                        Open <MenubarShortcut>⌘O</MenubarShortcut>
                    </MenubarItem>
                    <MenubarSeparator />
                    <MenubarItem>
                        Save <MenubarShortcut>⌘S</MenubarShortcut>
                    </MenubarItem>
                </MenubarContent>
            </MenubarMenu>
        </Menubar>
    ),
};

export const WithSubMenu: Story = {
    play: async function ({ canvas, canvasElement }) {
        const trigger = canvas.getByRole('menuitem', { name: 'View' });

        await userEvent.click(trigger);

        const body = within(canvasElement.ownerDocument.body);
        const subTrigger = body.getByText('Zoom');

        await expect(subTrigger).toBeInTheDocument();
        await expect(
            subTrigger.closest('[data-slot="menubar-sub-trigger"]'),
        ).toBeInTheDocument();
    },
    render: () => (
        <Menubar>
            <MenubarMenu>
                <MenubarTrigger>View</MenubarTrigger>
                <MenubarContent>
                    <MenubarItem>Full Screen</MenubarItem>
                    <MenubarSeparator />
                    <MenubarSub>
                        <MenubarSubTrigger>Zoom</MenubarSubTrigger>
                        <MenubarSubContent>
                            <MenubarItem>Zoom In</MenubarItem>
                            <MenubarItem>Zoom Out</MenubarItem>
                            <MenubarItem>Reset Zoom</MenubarItem>
                        </MenubarSubContent>
                    </MenubarSub>
                </MenubarContent>
            </MenubarMenu>
        </Menubar>
    ),
};

export const WithCheckboxItems: Story = {
    play: async function ({ canvas, canvasElement }) {
        const trigger = canvas.getByRole('menuitem', { name: 'View' });

        await userEvent.click(trigger);

        const body = within(canvasElement.ownerDocument.body);
        const statusBar = body.getByText('Status Bar');

        await expect(statusBar).toBeInTheDocument();
        await expect(
            statusBar.closest('[data-slot="menubar-checkbox-item"]'),
        ).toBeInTheDocument();
    },
    render: () => (
        <Menubar>
            <MenubarMenu>
                <MenubarTrigger>View</MenubarTrigger>
                <MenubarContent>
                    <MenubarCheckboxItem checked>
                        Status Bar
                    </MenubarCheckboxItem>
                    <MenubarCheckboxItem>Word Wrap</MenubarCheckboxItem>
                    <MenubarCheckboxItem checked>Minimap</MenubarCheckboxItem>
                </MenubarContent>
            </MenubarMenu>
        </Menubar>
    ),
};

export const WithRadioItems: Story = {
    play: async function ({ canvas, canvasElement }) {
        const trigger = canvas.getByRole('menuitem', { name: 'Theme' });

        await userEvent.click(trigger);

        const body = within(canvasElement.ownerDocument.body);
        const light = body.getByText('Light');

        await expect(light).toBeInTheDocument();
        await expect(
            light.closest('[data-slot="menubar-radio-item"]'),
        ).toBeInTheDocument();
    },
    render: () => (
        <Menubar>
            <MenubarMenu>
                <MenubarTrigger>Theme</MenubarTrigger>
                <MenubarContent>
                    <MenubarRadioGroup value="light">
                        <MenubarRadioItem value="light">Light</MenubarRadioItem>
                        <MenubarRadioItem value="dark">Dark</MenubarRadioItem>
                        <MenubarRadioItem value="system">
                            System
                        </MenubarRadioItem>
                    </MenubarRadioGroup>
                </MenubarContent>
            </MenubarMenu>
        </Menubar>
    ),
};

export const WithLabelsAndGroups: Story = {
    play: async function ({ canvas, canvasElement }) {
        const trigger = canvas.getByRole('menuitem', { name: 'Edit' });

        await userEvent.click(trigger);

        const body = within(canvasElement.ownerDocument.body);
        const label = body.getByText('Clipboard');

        await expect(label).toBeInTheDocument();
        await expect(label).toHaveAttribute('data-slot', 'menubar-label');
    },
    render: () => (
        <Menubar>
            <MenubarMenu>
                <MenubarTrigger>Edit</MenubarTrigger>
                <MenubarContent>
                    <MenubarLabel>Clipboard</MenubarLabel>
                    <MenubarGroup>
                        <MenubarItem>Cut</MenubarItem>
                        <MenubarItem>Copy</MenubarItem>
                        <MenubarItem>Paste</MenubarItem>
                    </MenubarGroup>
                    <MenubarSeparator />
                    <MenubarLabel>Selection</MenubarLabel>
                    <MenubarGroup>
                        <MenubarItem>Select All</MenubarItem>
                    </MenubarGroup>
                </MenubarContent>
            </MenubarMenu>
        </Menubar>
    ),
};

export const DestructiveItem: Story = {
    play: async function ({ canvas, canvasElement }) {
        const trigger = canvas.getByRole('menuitem', { name: 'Edit' });

        await userEvent.click(trigger);

        const body = within(canvasElement.ownerDocument.body);
        const deleteItem = body.getByText('Delete');
        const menuItem = deleteItem.closest(
            '[data-slot="menubar-item"]',
        ) as HTMLElement;

        await expect(menuItem).toBeInTheDocument();
        await expect(menuItem).toHaveAttribute('data-variant', 'destructive');
    },
    render: () => (
        <Menubar>
            <MenubarMenu>
                <MenubarTrigger>Edit</MenubarTrigger>
                <MenubarContent>
                    <MenubarItem>Cut</MenubarItem>
                    <MenubarItem>Copy</MenubarItem>
                    <MenubarSeparator />
                    <MenubarItem variant="destructive">Delete</MenubarItem>
                </MenubarContent>
            </MenubarMenu>
        </Menubar>
    ),
};

export const DisabledItems: Story = {
    play: async function ({ canvas, canvasElement }) {
        const trigger = canvas.getByRole('menuitem', { name: 'Edit' });

        await userEvent.click(trigger);

        const body = within(canvasElement.ownerDocument.body);
        const paste = body.getByText('Paste');
        const menuItem = paste.closest(
            '[data-slot="menubar-item"]',
        ) as HTMLElement;

        await expect(menuItem).toHaveAttribute('data-disabled', '');
    },
    render: () => (
        <Menubar>
            <MenubarMenu>
                <MenubarTrigger>Edit</MenubarTrigger>
                <MenubarContent>
                    <MenubarItem>Cut</MenubarItem>
                    <MenubarItem>Copy</MenubarItem>
                    <MenubarItem disabled>Paste</MenubarItem>
                </MenubarContent>
            </MenubarMenu>
        </Menubar>
    ),
};

export const InsetItems: Story = {
    play: async function ({ canvas, canvasElement }) {
        const trigger = canvas.getByRole('menuitem', { name: 'Format' });

        await userEvent.click(trigger);

        const body = within(canvasElement.ownerDocument.body);
        const bold = body.getByText('Bold');
        const menuItem = bold.closest(
            '[data-slot="menubar-item"]',
        ) as HTMLElement;

        await expect(menuItem).toHaveAttribute('data-inset', 'true');
    },
    render: () => (
        <Menubar>
            <MenubarMenu>
                <MenubarTrigger>Format</MenubarTrigger>
                <MenubarContent>
                    <MenubarItem inset>Bold</MenubarItem>
                    <MenubarItem inset>Italic</MenubarItem>
                    <MenubarItem inset>Underline</MenubarItem>
                </MenubarContent>
            </MenubarMenu>
        </Menubar>
    ),
};

export const WithClassName: Story = {
    play: async function ({ canvas }) {
        const menubar = canvas.getByRole('menubar');

        await expect(menubar).toHaveClass('custom-class');
    },
    render: () => (
        <Menubar className="custom-class">
            <MenubarMenu>
                <MenubarTrigger>File</MenubarTrigger>
                <MenubarContent>
                    <MenubarItem>New</MenubarItem>
                </MenubarContent>
            </MenubarMenu>
        </Menubar>
    ),
};

export const FullExample: Story = {
    play: async function ({ canvas, canvasElement }) {
        const triggers = canvas.getAllByRole('menuitem');

        await expect(triggers.length).toBeGreaterThanOrEqual(3);

        await userEvent.click(triggers[0]!);

        const body = within(canvasElement.ownerDocument.body);
        const newTab = body.getByText('New Tab');

        await expect(newTab).toBeInTheDocument();
    },
    render: () => (
        <Menubar>
            <MenubarMenu>
                <MenubarTrigger>File</MenubarTrigger>
                <MenubarContent>
                    <MenubarItem>
                        New Tab <MenubarShortcut>⌘T</MenubarShortcut>
                    </MenubarItem>
                    <MenubarItem>
                        New Window <MenubarShortcut>⌘N</MenubarShortcut>
                    </MenubarItem>
                    <MenubarSeparator />
                    <MenubarSub>
                        <MenubarSubTrigger>Share</MenubarSubTrigger>
                        <MenubarSubContent>
                            <MenubarItem>Email</MenubarItem>
                            <MenubarItem>Messages</MenubarItem>
                        </MenubarSubContent>
                    </MenubarSub>
                    <MenubarSeparator />
                    <MenubarItem>
                        Print <MenubarShortcut>⌘P</MenubarShortcut>
                    </MenubarItem>
                </MenubarContent>
            </MenubarMenu>
            <MenubarMenu>
                <MenubarTrigger>Edit</MenubarTrigger>
                <MenubarContent>
                    <MenubarItem>
                        Undo <MenubarShortcut>⌘Z</MenubarShortcut>
                    </MenubarItem>
                    <MenubarItem>
                        Redo <MenubarShortcut>⇧⌘Z</MenubarShortcut>
                    </MenubarItem>
                    <MenubarSeparator />
                    <MenubarItem>
                        Cut <MenubarShortcut>⌘X</MenubarShortcut>
                    </MenubarItem>
                    <MenubarItem>
                        Copy <MenubarShortcut>⌘C</MenubarShortcut>
                    </MenubarItem>
                    <MenubarItem>
                        Paste <MenubarShortcut>⌘V</MenubarShortcut>
                    </MenubarItem>
                    <MenubarSeparator />
                    <MenubarItem>
                        Select All <MenubarShortcut>⌘A</MenubarShortcut>
                    </MenubarItem>
                </MenubarContent>
            </MenubarMenu>
            <MenubarMenu>
                <MenubarTrigger>View</MenubarTrigger>
                <MenubarContent>
                    <MenubarCheckboxItem checked>Toolbar</MenubarCheckboxItem>
                    <MenubarCheckboxItem>Sidebar</MenubarCheckboxItem>
                    <MenubarSeparator />
                    <MenubarItem>
                        Full Screen <MenubarShortcut>⌃⌘F</MenubarShortcut>
                    </MenubarItem>
                </MenubarContent>
            </MenubarMenu>
        </Menubar>
    ),
};
