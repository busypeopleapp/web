import * as React from 'react';

import { BotButtonLabel } from '@busypeople/ui/components/bot-button-label';
import { Button } from '@busypeople/ui/components/button';
import { cn } from '@busypeople/ui/lib/utils';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fireEvent, waitFor } from 'storybook/test';

const left = { name: 'bot', position: 'left' } as const;
const right = { name: 'arrow-right', position: 'right' } as const;
const unknown = { name: 'not-an-icon-of-lucide' } as const;

/** What a button shows, in order: its icons, and `label`. */
const partsOf = (button: HTMLElement) =>
    [...button.children].map((child) =>
        child.tagName === 'svg'
            ? (/lucide-(\S+)/.exec(child.getAttribute('class') ?? '')?.[1] ??
              'room')
            : 'label',
    );

const shows = (button: HTMLElement, ...parts: string[]) =>
    waitFor(() => expect(partsOf(button)).toEqual(parts));

const meta: Meta<typeof BotButtonLabel> = {
    args: { children: 'Next' },
    component: BotButtonLabel,
    render: (args) => (
        <Button type="button" variant="outline">
            <BotButtonLabel {...args} />
        </Button>
    ),
    title: 'UI/BotButtonLabel',
};

export default meta;
type Story = StoryObj<typeof BotButtonLabel>;

export const Left: Story = {
    args: { icon: left },
    play: async ({ canvas }) => {
        const button = canvas.getByRole('button', { name: 'Next' });
        await shows(button, 'bot', 'label');
        const icon = button.querySelector('svg')!;
        await expect(icon).toHaveAttribute('aria-hidden', 'true');
        await expect(icon.getBoundingClientRect().width).toBe(16);
    },
};

export const Right: Story = {
    args: { icon: right },
    play: async ({ canvas }) => {
        await shows(canvas.getByRole('button'), 'label', 'arrow-right');
    },
};

/** An icon we don't have, on either side: the button of a label alone. */
export const Unknown: Story = {
    play: async ({ canvas }) => {
        const [plain, ...others] = canvas.getAllByRole('button');
        for (const button of others) {
            await expect(partsOf(button)).toEqual(['label']);
            await expect(button.getBoundingClientRect().width).toBe(
                plain.getBoundingClientRect().width,
            );
        }
    },
    render: ({ children }) => (
        <>
            {[
                undefined,
                { ...unknown, position: 'left' as const },
                { ...unknown, position: 'right' as const },
                { name: 'constructor', position: 'left' as const },
            ].map((icon, i) => (
                <Button key={i} type="button">
                    <BotButtonLabel icon={icon}>{children}</BotButtonLabel>
                </Button>
            ))}
        </>
    ),
};

/** The room of an icon is there before the icon. */
export const Loading: Story = {
    play: async ({ canvas }) => {
        fireEvent.click(canvas.getByRole('button', { name: 'Show' }));
        const button = canvas.getByRole('button', { name: 'Next' });
        await expect(partsOf(button)).toEqual(['room', 'label']);
        const { width } = button.getBoundingClientRect();
        await shows(button, 'rocket', 'label');
        await expect(button.getBoundingClientRect().width).toBe(width);
    },
    render: function Shown({ children }) {
        const [shown, setShown] = React.useState(false);
        return (
            <Button type="button" onClick={() => setShown(true)}>
                {shown ? (
                    <BotButtonLabel icon={{ name: 'rocket', position: 'left' }}>
                        {children}
                    </BotButtonLabel>
                ) : (
                    'Show'
                )}
            </Button>
        );
    },
};

/** Our check takes the place of the bot's icon, whatever its side. */
export const Used: Story = {
    play: async ({ canvas }) => {
        const [none, onLeft, onRight, lacking] = canvas.getAllByRole('button');
        await shows(none, 'check', 'label');
        await shows(onLeft, 'check', 'label');
        await shows(onRight, 'label', 'check');
        await shows(lacking, 'check', 'label');
    },
    render: ({ children }) => (
        <>
            {[
                undefined,
                left,
                right,
                { ...unknown, position: 'right' as const },
            ].map((icon, i) => (
                <Button key={i} type="button" variant="outline">
                    <BotButtonLabel icon={icon} sign="used">
                        {children}
                    </BotButtonLabel>
                </Button>
            ))}
        </>
    ),
};

/** Our external link sign goes on the other side of the bot's icon. */
export const External: Story = {
    play: async ({ canvas }) => {
        const [none, onLeft, onRight, lacking, same] =
            canvas.getAllByRole('button');
        await shows(none, 'external-link', 'label');
        await shows(onLeft, 'bot', 'label', 'external-link');
        await shows(onRight, 'external-link', 'label', 'arrow-right');
        await shows(lacking, 'external-link', 'label');
        // The bot chose the same one: not twice.
        await shows(same, 'label', 'external-link');
    },
    render: ({ children }) => (
        <>
            {[
                undefined,
                left,
                right,
                { ...unknown, position: 'left' as const },
                { name: 'external-link', position: 'right' as const },
            ].map((icon, i) => (
                <Button key={i} type="button" variant="outline">
                    <BotButtonLabel icon={icon} sign="external">
                        {children}
                    </BotButtonLabel>
                </Button>
            ))}
        </>
    ),
};

/** On several lines, the icons keep their size and stay in the button. */
export const LongLabel: Story = {
    args: { children: 'W'.repeat(64) },
    play: async ({ canvas }) => {
        for (const button of canvas.getAllByRole('button')) {
            await waitFor(() => expect(partsOf(button)).not.toContain('room'));
            const box = button.getBoundingClientRect();
            await expect(box.width).toBeLessThanOrEqual(200);
            for (const child of button.children) {
                const { left, right, width } = child.getBoundingClientRect();
                await expect(left).toBeGreaterThanOrEqual(box.left);
                await expect(right).toBeLessThanOrEqual(box.right);
                if (child.tagName === 'svg') await expect(width).toBe(16);
            }
        }
    },
    render: ({ children }) => (
        <div style={{ width: 200 }}>
            {[left, right].map((icon) => (
                <Button
                    className={cn(
                        'h-auto',
                        'max-w-full',
                        'shrink',
                        'whitespace-normal',
                        'wrap-anywhere',
                    )}
                    key={icon.name}
                    type="button"
                >
                    <BotButtonLabel icon={icon} sign="external">
                        {children}
                    </BotButtonLabel>
                </Button>
            ))}
        </div>
    ),
};
