import { ChatMarkdown } from '@busypeople/ui/components/chat-markdown';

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
