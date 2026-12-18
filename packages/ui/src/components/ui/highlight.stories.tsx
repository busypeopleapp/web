import { Highlight } from '@busypeople/ui/components/highlight';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';

const meta: Meta<typeof Highlight> = {
    component: Highlight,
    title: 'UI/Highlight',
};
export default meta;
type Story = StoryObj<typeof Highlight>;

/** Every match marked, whatever its case. */
export const MarksEachMatch: Story = {
    args: {
        query: 'email',
        text: 'Email used as sender for outgoing emails',
    },
    play: async ({ canvasElement }) => {
        const marks = [
            ...canvasElement.querySelectorAll('[data-slot="highlight"]'),
        ].map((m) => m.textContent);
        await expect(marks).toEqual(['Email', 'email']);
        await expect(canvasElement).toHaveTextContent(
            'Email used as sender for outgoing emails',
        );
    },
};

/** Accents ignored: "evenement" finds "Événement". */
export const IgnoresAccents: Story = {
    args: { query: 'evenement', text: 'Événement à venir' },
    play: async ({ canvasElement }) => {
        await expect(
            canvasElement.querySelector('[data-slot="highlight"]'),
        ).toHaveTextContent('Événement');
    },
};

/** Nothing searched, or not found: the text as is. */
export const NoMatch: Story = {
    args: { query: 'zzz', text: 'Outbox batch size' },
    play: async ({ canvasElement }) => {
        await expect(
            canvasElement.querySelector('[data-slot="highlight"]'),
        ).toBeNull();
        await expect(canvasElement).toHaveTextContent('Outbox batch size');
    },
};
