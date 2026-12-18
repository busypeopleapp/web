import { Button } from '@busypeople/ui/components/button';
import {
    Drawer,
    DrawerClose,
    DrawerContent,
    DrawerDescription,
    DrawerFooter,
    DrawerHeader,
    DrawerTitle,
    DrawerTrigger,
} from '@busypeople/ui/components/drawer';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, within } from 'storybook/test';

const meta: Meta<typeof Drawer> = {
    component: Drawer,
    tags: ['autodocs'],
    title: 'UI/Drawer',
};

export default meta;
type Story = StoryObj<typeof Drawer>;

export const Default: Story = {
    play: async function ({ canvas, canvasElement }) {
        const trigger = canvas.getByRole('button', { name: 'Open Drawer' });

        await expect(trigger).toBeInTheDocument();

        await userEvent.click(trigger);

        const body = within(canvasElement.ownerDocument.body);

        await expect(body.getByText('Drawer Title')).toBeInTheDocument();
        await expect(
            body.getByText('This is a description of the drawer content.'),
        ).toBeInTheDocument();

        const content = canvasElement.ownerDocument.body.querySelector(
            '[data-slot="drawer-content"]',
        );
        await expect(content).toBeInTheDocument();
    },
    render: () => (
        <Drawer>
            <DrawerTrigger asChild>
                <Button variant="outline">Open Drawer</Button>
            </DrawerTrigger>
            <DrawerContent>
                <DrawerHeader>
                    <DrawerTitle>Drawer Title</DrawerTitle>
                    <DrawerDescription>
                        This is a description of the drawer content.
                    </DrawerDescription>
                </DrawerHeader>
                <DrawerFooter>
                    <DrawerClose asChild>
                        <Button variant="outline">Close</Button>
                    </DrawerClose>
                </DrawerFooter>
            </DrawerContent>
        </Drawer>
    ),
};

export const WithFooterActions: Story = {
    play: async function ({ canvas, canvasElement }) {
        await userEvent.click(
            canvas.getByRole('button', { name: 'Edit Profile' }),
        );

        const doc = canvasElement.ownerDocument.body;

        await expect(
            doc.querySelector('[data-slot="drawer-title"]'),
        ).toHaveTextContent('Edit Profile');
        await expect(
            doc.querySelector('[data-slot="drawer-description"]'),
        ).toHaveTextContent('Make changes to your profile here.');

        await expect(
            doc.querySelector('[data-slot="drawer-footer"]'),
        ).toBeInTheDocument();

        const body = within(doc);
        await expect(
            body.getByRole('button', { name: 'Save changes' }),
        ).toBeInTheDocument();
        await expect(
            body.getByRole('button', { name: 'Cancel' }),
        ).toBeInTheDocument();
    },
    render: () => (
        <Drawer>
            <DrawerTrigger asChild>
                <Button variant="outline">Edit Profile</Button>
            </DrawerTrigger>
            <DrawerContent>
                <DrawerHeader>
                    <DrawerTitle>Edit Profile</DrawerTitle>
                    <DrawerDescription>
                        Make changes to your profile here.
                    </DrawerDescription>
                </DrawerHeader>
                <DrawerFooter>
                    <Button>Save changes</Button>
                    <DrawerClose asChild>
                        <Button variant="outline">Cancel</Button>
                    </DrawerClose>
                </DrawerFooter>
            </DrawerContent>
        </Drawer>
    ),
};

export const RightDirection: Story = {
    play: async function ({ canvas, canvasElement }) {
        await userEvent.click(
            canvas.getByRole('button', { name: 'Open Right' }),
        );

        const body = within(canvasElement.ownerDocument.body);

        await expect(body.getByText('Right Drawer')).toBeInTheDocument();

        const content = canvasElement.ownerDocument.body.querySelector(
            '[data-slot="drawer-content"]',
        );
        await expect(content).toBeInTheDocument();
        await expect(content).toHaveAttribute(
            'data-vaul-drawer-direction',
            'right',
        );
    },
    render: () => (
        <Drawer direction="right">
            <DrawerTrigger asChild>
                <Button variant="outline">Open Right</Button>
            </DrawerTrigger>
            <DrawerContent>
                <DrawerHeader>
                    <DrawerTitle>Right Drawer</DrawerTitle>
                    <DrawerDescription>
                        This drawer slides in from the right.
                    </DrawerDescription>
                </DrawerHeader>
                <DrawerFooter>
                    <DrawerClose asChild>
                        <Button variant="outline">Close</Button>
                    </DrawerClose>
                </DrawerFooter>
            </DrawerContent>
        </Drawer>
    ),
};

export const LeftDirection: Story = {
    play: async function ({ canvas, canvasElement }) {
        await userEvent.click(
            canvas.getByRole('button', { name: 'Open Left' }),
        );

        const body = within(canvasElement.ownerDocument.body);

        await expect(body.getByText('Left Drawer')).toBeInTheDocument();

        const content = canvasElement.ownerDocument.body.querySelector(
            '[data-slot="drawer-content"]',
        );
        await expect(content).toHaveAttribute(
            'data-vaul-drawer-direction',
            'left',
        );
    },
    render: () => (
        <Drawer direction="left">
            <DrawerTrigger asChild>
                <Button variant="outline">Open Left</Button>
            </DrawerTrigger>
            <DrawerContent>
                <DrawerHeader>
                    <DrawerTitle>Left Drawer</DrawerTitle>
                    <DrawerDescription>
                        This drawer slides in from the left.
                    </DrawerDescription>
                </DrawerHeader>
                <DrawerFooter>
                    <DrawerClose asChild>
                        <Button variant="outline">Close</Button>
                    </DrawerClose>
                </DrawerFooter>
            </DrawerContent>
        </Drawer>
    ),
};

export const DataSlots: Story = {
    play: async function ({ canvas, canvasElement }) {
        await userEvent.click(canvas.getByRole('button', { name: 'Open' }));

        const doc = canvasElement.ownerDocument.body;

        await expect(
            doc.querySelector('[data-slot="drawer-overlay"]'),
        ).toBeInTheDocument();
        await expect(
            doc.querySelector('[data-slot="drawer-content"]'),
        ).toBeInTheDocument();
        await expect(
            doc.querySelector('[data-slot="drawer-header"]'),
        ).toBeInTheDocument();
        await expect(
            doc.querySelector('[data-slot="drawer-title"]'),
        ).toBeInTheDocument();
        await expect(
            doc.querySelector('[data-slot="drawer-description"]'),
        ).toBeInTheDocument();
        await expect(
            doc.querySelector('[data-slot="drawer-footer"]'),
        ).toBeInTheDocument();
        await expect(
            doc.querySelector('[data-slot="drawer-close"]'),
        ).toBeInTheDocument();
    },
    render: () => (
        <Drawer>
            <DrawerTrigger asChild>
                <Button variant="outline">Open</Button>
            </DrawerTrigger>
            <DrawerContent>
                <DrawerHeader>
                    <DrawerTitle>Title</DrawerTitle>
                    <DrawerDescription>Description</DrawerDescription>
                </DrawerHeader>
                <DrawerFooter>
                    <DrawerClose asChild>
                        <Button variant="outline">Close</Button>
                    </DrawerClose>
                </DrawerFooter>
            </DrawerContent>
        </Drawer>
    ),
};

export const WithClassName: Story = {
    play: async function ({ canvas, canvasElement }) {
        await userEvent.click(canvas.getByRole('button', { name: 'Open' }));

        const content = canvasElement.ownerDocument.body.querySelector(
            '[data-slot="drawer-content"]',
        );
        await expect(content).toHaveClass('custom-class');
    },
    render: () => (
        <Drawer>
            <DrawerTrigger asChild>
                <Button variant="outline">Open</Button>
            </DrawerTrigger>
            <DrawerContent className="custom-class">
                <DrawerHeader>
                    <DrawerTitle>Styled Drawer</DrawerTitle>
                </DrawerHeader>
            </DrawerContent>
        </Drawer>
    ),
};
