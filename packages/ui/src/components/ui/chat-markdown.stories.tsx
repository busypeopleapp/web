import { pagePath } from '@busypeople/lib/documents/links';
import { ChatMarkdown } from '@busypeople/ui/components/chat-markdown';
import ReferencesContext from '@busypeople/ui/hooks/references/context';
import defaultReferences from '@busypeople/ui/hooks/references/default';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';

const ANN = '0190a0e0-0000-7000-8000-00000000000a';

const meta: Meta<typeof ChatMarkdown> = {
    args: {
        mention: (m) => (
            <mark data-testid="mention">
                {'id' in m ? `@Ann (${m.id.slice(-1)})` : `@${m.everyone}`}
            </mark>
        ),
    },
    component: ChatMarkdown,
    tags: ['autodocs'],
    title: 'UI/ChatMarkdown',
};

export default meta;
type Story = StoryObj<typeof ChatMarkdown>;

/** The relative luminance (WCAG) of a CSS color, in any notation. */
function luminance(color: string) {
    const context = document.createElement('canvas').getContext('2d')!;
    context.fillStyle = color;
    context.fillRect(0, 0, 1, 1);
    const [r, g, b] = [...context.getImageData(0, 0, 1, 1).data].map((v) =>
        v / 255 <= 0.04045
            ? v / 255 / 12.92
            : ((v / 255 + 0.055) / 1.055) ** 2.4,
    );
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export const Formatting: Story = {
    args: {
        body: [
            '**Bold**, _italic_, ~~struck~~ and `code`.',
            'A [link](https://example.com) and https://busypeople.app',
            '',
            '> A quote',
            '',
            '- one',
            '- two',
            '',
            '```',
            'const a = 1;',
            '```',
        ].join('\n'),
    },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await expect(canvas.getByText('Bold').tagName).toBe('STRONG');
        await expect(canvas.getByText('italic').tagName).toBe('EM');
        await expect(canvas.getByText('struck').tagName).toBe('DEL');
        const link = canvas.getByRole('link', { name: 'link' });
        await expect(link).toHaveAttribute('target', '_blank');
        await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
        await expect(
            canvas.getByRole('link', { name: 'https://busypeople.app' }),
        ).toBeInTheDocument();
        await expect(canvasElement.querySelector('blockquote')).not.toBeNull();
        await expect(canvas.getAllByRole('listitem')).toHaveLength(2);
        await expect(canvasElement.querySelector('pre')).toHaveTextContent(
            'const a = 1;',
        );
    },
};

/** Links stay readable (WCAG AA: 4.5) on every surface, in both themes. */
export const LinkContrast: Story = {
    args: { body: 'A [link](https://example.com)' },
    play: async ({ canvasElement }) => {
        const root = document.documentElement;
        const wasDark = root.classList.contains('dark');
        const link = within(canvasElement).getByRole('link');
        try {
            for (const dark of [false, true]) {
                root.classList.toggle('dark', dark);
                // Colors may fade from a theme to the other: go to their end.
                document.getAnimations().forEach((a) => a.finish());
                const text = luminance(getComputedStyle(link).color);
                for (const surface of ['background', 'card', 'muted']) {
                    const value = getComputedStyle(root).getPropertyValue(
                        `--${surface}`,
                    );
                    const behind = luminance(`oklch(${value})`);
                    const [low, high] = [text, behind].sort((x, y) => x - y);
                    await expect(
                        (high + 0.05) / (low + 0.05),
                        `${dark ? 'dark' : 'light'}, on ${surface}`,
                    ).toBeGreaterThan(4.5);
                }
            }
        } finally {
            root.classList.toggle('dark', wasDark);
        }
    },
};

/**
 * A link to a page of the app goes through the app's link, in this tab: a
 * new one would leave the call this tab is in behind. Others open in a new
 * tab.
 */
export const AppLinks: Story = {
    args: {
        body: 'Read [the plan](https://acme.example.com/docs/d1#b1), https://acme.example.com/docs/d2 and [that](https://example.com/docs/d1)',
    },
    decorators: [
        (Story) => (
            <ReferencesContext.Provider
                value={{
                    ...defaultReferences,
                    linkComponent: ({ children, ...props }) => (
                        <a data-app-link {...props}>
                            {children}
                        </a>
                    ),
                    pageOf: (href) =>
                        pagePath(href, 'https://acme.example.com/'),
                }}
            >
                <Story />
            </ReferencesContext.Provider>
        ),
    ],
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        for (const [name, path] of [
            ['the plan', '/docs/d1#b1'],
            ['https://acme.example.com/docs/d2', '/docs/d2'],
        ]) {
            const link = canvas.getByRole('link', { name });
            await expect(link).toHaveAttribute('data-app-link');
            await expect(link).toHaveAttribute('href', path);
            await expect(link).not.toHaveAttribute('target');
        }
        const other = canvas.getByRole('link', { name: 'that' });
        await expect(other).not.toHaveAttribute('data-app-link');
        await expect(other).toHaveAttribute('target', '_blank');
    },
};

export const Mentions: Story = {
    args: {
        body: `Hi <@${ANN}>, see @here and @channel. Not mail@here, nor \`<@${ANN}>\`.`,
    },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        const mentions = canvas.getAllByTestId('mention');
        await expect(mentions.map((m) => m.textContent)).toEqual([
            '@Ann (a)',
            '@here',
            '@channel',
        ]);
        // In code, a mention stays as typed.
        await expect(canvasElement.querySelector('code')).toHaveTextContent(
            `<@${ANN}>`,
        );
    },
};

/** Headings show as paragraphs, images as links, HTML as typed. */
export const NoHTML: Story = {
    args: {
        body: '# Title\n\n<script>alert(1)</script><b>bold</b>\n\nSee ![a cat](https://example.com/a.png)',
    },
    play: async ({ canvasElement }) => {
        await expect(canvasElement.querySelector('h1')).toBeNull();
        await expect(canvasElement.querySelector('script')).toBeNull();
        await expect(canvasElement.querySelector('b')).toBeNull();
        await expect(canvasElement.querySelector('img')).toBeNull();
        await expect(
            within(canvasElement).getByRole('link', { name: 'a cat' }),
        ).toHaveAttribute('href', 'https://example.com/a.png');
        const canvas = within(canvasElement);
        await expect(canvas.getByText('Title').tagName).toBe('P');
        await expect(
            canvas.getByText(/<script>alert\(1\)<\/script>/),
        ).toBeInTheDocument();
    },
};

/** A `:shortcode:` shows its emoji when known, else as typed. */
export const Shortcodes: Story = {
    args: {
        body: 'Well done :parrot: :unknown: at 10:30:00',
        emoji: (code) => (code === 'parrot' ? <b>PARROT</b> : null),
    },
    play: async ({ canvasElement }) => {
        await expect(canvasElement).toHaveTextContent(
            'Well done PARROT :unknown: at 10:30:00',
        );
    },
};
