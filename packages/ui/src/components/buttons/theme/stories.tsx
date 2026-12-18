import React from 'react';

import { ThemeButton } from '@busypeople/ui/buttons/theme';
import type { Theme } from '@busypeople/ui/hooks/theme/context';
import { ThemeContext } from '@busypeople/ui/hooks/theme/context';
import type { IThemeContextValue } from '@busypeople/ui/hooks/theme/context';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, within } from 'storybook/test';

const meta: Meta<typeof ThemeButton> = {
    component: ThemeButton,
    decorators: [
        (Story) => {
            const [theme, setTheme] = React.useState<Theme>('light');

            const value: IThemeContextValue = {
                setTheme,
                theme,
            };

            return (
                <ThemeContext.Provider value={value}>
                    <Story />
                </ThemeContext.Provider>
            );
        },
    ],
    tags: ['autodocs'],
    title: 'Buttons/ThemeButton',
};

export default meta;
type Story = StoryObj<typeof ThemeButton>;

export const Default: Story = {
    play: async function ({ canvas }) {
        const trigger = canvas.getByRole('button');

        await expect(trigger).toBeInTheDocument();
        await expect(trigger).toHaveAttribute('data-slot', 'theme-button');
    },
};

export const OpenDropdown: Story = {
    play: async function ({ canvas, canvasElement }) {
        const trigger = canvas.getByRole('button');

        await userEvent.click(trigger);

        const body = within(canvasElement.ownerDocument.body);
        const lightOption = body.getByText('Light');
        const darkOption = body.getByText('Dark');
        const systemOption = body.getByText('System');

        await expect(lightOption).toBeInTheDocument();
        await expect(darkOption).toBeInTheDocument();
        await expect(systemOption).toBeInTheDocument();
    },
};

export const SelectTheme: Story = {
    play: async function ({ canvas, canvasElement }) {
        const trigger = canvas.getByRole('button');

        await userEvent.click(trigger);

        const body = within(canvasElement.ownerDocument.body);
        const darkOption = body.getByText('Dark');

        await userEvent.click(darkOption);

        // Re-open to verify Dark is now selected
        await userEvent.click(trigger);

        const darkRadio = body.getByRole('menuitemradio', { name: /Dark/ });
        await expect(darkRadio).toHaveAttribute('data-state', 'checked');
    },
};

export const WithClassName: Story = {
    args: {
        className: 'custom-class',
    },
    play: async function ({ canvas }) {
        const trigger = canvas.getByRole('button');

        await expect(trigger).toHaveClass('custom-class');
    },
};
