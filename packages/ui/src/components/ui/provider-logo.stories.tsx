import { ProviderLogo } from '@busypeople/ui/components/provider-logo';
import { cn } from '@busypeople/ui/lib/utils';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';

const meta: Meta<typeof ProviderLogo> = {
    args: { className: 'size-8', provider: 'google' },
    component: ProviderLogo,
    tags: ['autodocs'],
    title: 'UI/ProviderLogo',
};

export default meta;
type Story = StoryObj<typeof ProviderLogo>;

const PROVIDERS = [
    'google',
    'microsoft',
    'github',
    'apple',
    'linkedin',
    'oidc:c1',
    'saml:c2',
    'ldap:c3',
    'oidc',
    'unknown',
];

/** One provider's logo, decorative (the text next to it names it). */
export const Google: Story = {
    play: async ({ canvasElement }) => {
        const svg = canvasElement.querySelector('svg');
        await expect(svg).toHaveAttribute('aria-hidden', 'true');
    },
};

/**
 * Every method: the brands' logos for Google, Microsoft, GitHub, Apple and
 * LinkedIn, a fingerprint for a workspace's identity providers, nothing for
 * unknown ids.
 */
export const All: Story = {
    play: async ({ canvas }) => {
        for (const provider of PROVIDERS) {
            const cell = canvas.getByTestId(provider);
            await expect(!!cell.querySelector('svg')).toBe(
                provider !== 'unknown',
            );
        }
    },
    render: (args) => (
        <ul className={cn('flex', 'flex-wrap', 'gap-4')}>
            {PROVIDERS.map((provider) => (
                <li
                    className={cn('flex', 'flex-col', 'gap-1', 'items-center')}
                    data-testid={provider}
                    key={provider}
                >
                    <ProviderLogo {...args} provider={provider} />
                    <span className={cn('text-xs')}>{provider}</span>
                </li>
            ))}
        </ul>
    ),
};

/** Two Google logos on one page draw with ids of their own. */
export const UniqueIds: Story = {
    play: async ({ canvasElement }) => {
        const ids = [...canvasElement.querySelectorAll('[id]')].map(
            (e) => e.id,
        );
        await expect(ids.length).toBeGreaterThan(0);
        await expect(new Set(ids).size).toBe(ids.length);
    },
    render: (args) => (
        <div className={cn('flex', 'gap-4')}>
            <ProviderLogo {...args} />
            <ProviderLogo {...args} />
        </div>
    ),
};
