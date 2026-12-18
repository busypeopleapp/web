import { Button } from '@busypeople/ui/components/button';
import {
    Sheet,
    SheetClose,
    SheetContent,
    SheetDescription,
    SheetFooter,
    SheetHeader,
    SheetTitle,
    SheetTrigger,
} from '@busypeople/ui/components/sheet';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, within } from 'storybook/test';

const meta: Meta<typeof Sheet> = {
    component: Sheet,
    tags: ['autodocs'],
    title: 'UI/Sheet',
};

export default meta;
type Story = StoryObj<typeof Sheet>;

export const Default: Story = {
    play: async function ({ canvas, canvasElement }) {
        const trigger = canvas.getByRole('button', { name: 'Open Sheet' });

        await expect(trigger).toBeInTheDocument();

        await userEvent.click(trigger);

        const body = within(canvasElement.ownerDocument.body);

        await expect(body.getByText('Sheet Title')).toBeInTheDocument();
        await expect(
            body.getByText('This is a description of the sheet content.'),
        ).toBeInTheDocument();

        const content = canvasElement.ownerDocument.body.querySelector(
            '[data-slot="sheet-content"]',
        );
        await expect(content).toBeInTheDocument();
    },
    render: () => (
        <Sheet>
            <SheetTrigger asChild>
                <Button variant="outline">Open Sheet</Button>
            </SheetTrigger>
            <SheetContent>
                <SheetHeader>
                    <SheetTitle>Sheet Title</SheetTitle>
                    <SheetDescription>
                        This is a description of the sheet content.
                    </SheetDescription>
                </SheetHeader>
                <SheetFooter>
                    <SheetClose asChild>
                        <Button variant="outline">Close</Button>
                    </SheetClose>
                </SheetFooter>
            </SheetContent>
        </Sheet>
    ),
};

export const LeftSide: Story = {
    play: async function ({ canvas, canvasElement }) {
        await userEvent.click(
            canvas.getByRole('button', { name: 'Open Left' }),
        );

        const body = within(canvasElement.ownerDocument.body);

        await expect(body.getByText('Left Sheet')).toBeInTheDocument();

        const content = canvasElement.ownerDocument.body.querySelector(
            '[data-slot="sheet-content"]',
        );
        await expect(content).toHaveClass('left-0');
    },
    render: () => (
        <Sheet>
            <SheetTrigger asChild>
                <Button variant="outline">Open Left</Button>
            </SheetTrigger>
            <SheetContent side="left">
                <SheetHeader>
                    <SheetTitle>Left Sheet</SheetTitle>
                    <SheetDescription>
                        This sheet slides in from the left.
                    </SheetDescription>
                </SheetHeader>
            </SheetContent>
        </Sheet>
    ),
};

export const TopSide: Story = {
    play: async function ({ canvas, canvasElement }) {
        await userEvent.click(canvas.getByRole('button', { name: 'Open Top' }));

        const body = within(canvasElement.ownerDocument.body);

        await expect(body.getByText('Top Sheet')).toBeInTheDocument();

        const content = canvasElement.ownerDocument.body.querySelector(
            '[data-slot="sheet-content"]',
        );
        await expect(content).toHaveClass('top-0');
    },
    render: () => (
        <Sheet>
            <SheetTrigger asChild>
                <Button variant="outline">Open Top</Button>
            </SheetTrigger>
            <SheetContent side="top">
                <SheetHeader>
                    <SheetTitle>Top Sheet</SheetTitle>
                    <SheetDescription>
                        This sheet slides in from the top.
                    </SheetDescription>
                </SheetHeader>
            </SheetContent>
        </Sheet>
    ),
};

export const BottomSide: Story = {
    play: async function ({ canvas, canvasElement }) {
        await userEvent.click(
            canvas.getByRole('button', { name: 'Open Bottom' }),
        );

        const body = within(canvasElement.ownerDocument.body);

        await expect(body.getByText('Bottom Sheet')).toBeInTheDocument();

        const content = canvasElement.ownerDocument.body.querySelector(
            '[data-slot="sheet-content"]',
        );
        await expect(content).toHaveClass('bottom-0');
    },
    render: () => (
        <Sheet>
            <SheetTrigger asChild>
                <Button variant="outline">Open Bottom</Button>
            </SheetTrigger>
            <SheetContent side="bottom">
                <SheetHeader>
                    <SheetTitle>Bottom Sheet</SheetTitle>
                    <SheetDescription>
                        This sheet slides in from the bottom.
                    </SheetDescription>
                </SheetHeader>
            </SheetContent>
        </Sheet>
    ),
};

export const WithFooterActions: Story = {
    play: async function ({ canvas, canvasElement }) {
        await userEvent.click(
            canvas.getByRole('button', { name: 'Edit Profile' }),
        );

        const doc = canvasElement.ownerDocument.body;

        await expect(
            doc.querySelector('[data-slot="sheet-title"]'),
        ).toHaveTextContent('Edit Profile');

        await expect(
            doc.querySelector('[data-slot="sheet-footer"]'),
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
        <Sheet>
            <SheetTrigger asChild>
                <Button variant="outline">Edit Profile</Button>
            </SheetTrigger>
            <SheetContent>
                <SheetHeader>
                    <SheetTitle>Edit Profile</SheetTitle>
                    <SheetDescription>
                        Make changes to your profile here.
                    </SheetDescription>
                </SheetHeader>
                <SheetFooter>
                    <Button>Save changes</Button>
                    <SheetClose asChild>
                        <Button variant="outline">Cancel</Button>
                    </SheetClose>
                </SheetFooter>
            </SheetContent>
        </Sheet>
    ),
};

export const WithoutCloseButton: Story = {
    play: async function ({ canvas, canvasElement }) {
        await userEvent.click(canvas.getByRole('button', { name: 'Open' }));

        const body = within(canvasElement.ownerDocument.body);

        await expect(body.getByText('No Close Button')).toBeInTheDocument();

        const srClose = body.queryByText('Close', { selector: '.sr-only' });
        await expect(srClose).not.toBeInTheDocument();
    },
    render: () => (
        <Sheet>
            <SheetTrigger asChild>
                <Button variant="outline">Open</Button>
            </SheetTrigger>
            <SheetContent showCloseButton={false}>
                <SheetHeader>
                    <SheetTitle>No Close Button</SheetTitle>
                    <SheetDescription>
                        This sheet has no built-in close button.
                    </SheetDescription>
                </SheetHeader>
                <SheetFooter>
                    <SheetClose asChild>
                        <Button variant="outline">Dismiss</Button>
                    </SheetClose>
                </SheetFooter>
            </SheetContent>
        </Sheet>
    ),
};

export const CloseButton: Story = {
    play: async function ({ canvas, canvasElement }) {
        await userEvent.click(canvas.getByRole('button', { name: 'Open' }));

        const body = within(canvasElement.ownerDocument.body);

        await expect(body.getByText('Close')).toBeInTheDocument();
        await expect(body.getByText('Close')).toHaveClass('sr-only');
    },
    render: () => (
        <Sheet>
            <SheetTrigger asChild>
                <Button variant="outline">Open</Button>
            </SheetTrigger>
            <SheetContent>
                <SheetHeader>
                    <SheetTitle>With Close Button</SheetTitle>
                    <SheetDescription>
                        The default close button is visible.
                    </SheetDescription>
                </SheetHeader>
            </SheetContent>
        </Sheet>
    ),
};

export const DataSlots: Story = {
    play: async function ({ canvas, canvasElement }) {
        await userEvent.click(canvas.getByRole('button', { name: 'Open' }));

        const doc = canvasElement.ownerDocument.body;

        await expect(
            doc.querySelector('[data-slot="sheet-overlay"]'),
        ).toBeInTheDocument();
        await expect(
            doc.querySelector('[data-slot="sheet-content"]'),
        ).toBeInTheDocument();
        await expect(
            doc.querySelector('[data-slot="sheet-header"]'),
        ).toBeInTheDocument();
        await expect(
            doc.querySelector('[data-slot="sheet-title"]'),
        ).toBeInTheDocument();
        await expect(
            doc.querySelector('[data-slot="sheet-description"]'),
        ).toBeInTheDocument();
        await expect(
            doc.querySelector('[data-slot="sheet-footer"]'),
        ).toBeInTheDocument();
        await expect(
            doc.querySelector('[data-slot="sheet-close"]'),
        ).toBeInTheDocument();
    },
    render: () => (
        <Sheet>
            <SheetTrigger asChild>
                <Button variant="outline">Open</Button>
            </SheetTrigger>
            <SheetContent>
                <SheetHeader>
                    <SheetTitle>Title</SheetTitle>
                    <SheetDescription>Description</SheetDescription>
                </SheetHeader>
                <SheetFooter>
                    <SheetClose asChild>
                        <Button variant="outline">Close</Button>
                    </SheetClose>
                </SheetFooter>
            </SheetContent>
        </Sheet>
    ),
};

export const WithClassName: Story = {
    play: async function ({ canvas, canvasElement }) {
        await userEvent.click(canvas.getByRole('button', { name: 'Open' }));

        const content = canvasElement.ownerDocument.body.querySelector(
            '[data-slot="sheet-content"]',
        );
        await expect(content).toHaveClass('custom-class');
    },
    render: () => (
        <Sheet>
            <SheetTrigger asChild>
                <Button variant="outline">Open</Button>
            </SheetTrigger>
            <SheetContent className="custom-class">
                <SheetHeader>
                    <SheetTitle>Styled Sheet</SheetTitle>
                </SheetHeader>
            </SheetContent>
        </Sheet>
    ),
};
